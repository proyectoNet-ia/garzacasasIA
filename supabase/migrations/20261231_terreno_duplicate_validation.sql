-- ============================================================================
-- Validación global anti-duplicados para Terrenos (property_type = 'Terreno')
-- Idempotente. Bloquea duplicados exactos y permite advertir lotes similares.
-- ============================================================================

-- 1. Distancia Haversine en metros entre dos coordenadas GPS
CREATE OR REPLACE FUNCTION public.haversine_meters(
    lat1 DOUBLE PRECISION,
    lng1 DOUBLE PRECISION,
    lat2 DOUBLE PRECISION,
    lng2 DOUBLE PRECISION
)
RETURNS DOUBLE PRECISION
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT 2.0 * 6371000.0 * asin(
        sqrt(
            LEAST(
                1.0,
                GREATEST(
                    0.0,
                    power(sin(radians(lat2 - lat1) / 2.0), 2)
                    + cos(radians(lat1)) * cos(radians(lat2))
                    * power(sin(radians(lng2 - lng1) / 2.0), 2)
                )
            )
        )
    );
$$;

-- 2. Índice parcial para consultas rápidas de terrenos activos/borrador
CREATE INDEX IF NOT EXISTS idx_properties_terreno_dedup
    ON public.properties (municipio_clave, price)
    WHERE lower(COALESCE(property_type, '')) = 'terreno'
      AND status IN ('active', 'draft');

-- 3. Trigger para bloquear duplicados exactos de terreno en INSERT / UPDATE
CREATE OR REPLACE FUNCTION public.prevent_exact_duplicate_terreno()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_sqft NUMERIC;
    v_loc TEXT;
BEGIN
    IF lower(COALESCE(NEW.property_type, '')) <> 'terreno'
       OR COALESCE(NEW.status, 'active') NOT IN ('active', 'draft') THEN
        RETURN NEW;
    END IF;

    v_sqft := CASE
        WHEN COALESCE(NEW.features->>'sqft', '') ~ '^\d+(\.\d+)?$' THEN (NEW.features->>'sqft')::NUMERIC
        ELSE 0
    END;
    v_loc := lower(trim(COALESCE(NEW.location, '')));

    -- Regla 1: Coordenadas GPS a <= 15 metros
    IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL THEN
        IF EXISTS (
            SELECT 1
            FROM public.properties p
            WHERE p.id IS DISTINCT FROM NEW.id
              AND lower(COALESCE(p.property_type, '')) = 'terreno'
              AND p.status IN ('active', 'draft')
              AND p.latitude IS NOT NULL
              AND p.longitude IS NOT NULL
              AND public.haversine_meters(NEW.latitude, NEW.longitude, p.latitude, p.longitude) <= 15.0
        ) THEN
            RAISE EXCEPTION 'DUPLICATE_TERRENO_COORDS: Ya existe un terreno publicado en estas mismas coordenadas (a menos de 15m).'
                USING ERRCODE = '23505';
        END IF;
    END IF;

    -- Regla 2: Misma ubicación normalizada + misma superficie (m²) + mismo precio
    IF v_loc <> '' AND v_sqft > 0 AND COALESCE(NEW.price, 0) > 0 THEN
        IF EXISTS (
            SELECT 1
            FROM public.properties p
            WHERE p.id IS DISTINCT FROM NEW.id
              AND lower(COALESCE(p.property_type, '')) = 'terreno'
              AND p.status IN ('active', 'draft')
              AND lower(trim(COALESCE(p.location, ''))) = v_loc
              AND (
                  CASE
                      WHEN COALESCE(p.features->>'sqft', '') ~ '^\d+(\.\d+)?$' THEN (p.features->>'sqft')::NUMERIC
                      ELSE 0
                  END
              ) = v_sqft
              AND COALESCE(p.price, 0) = NEW.price
        ) THEN
            RAISE EXCEPTION 'DUPLICATE_TERRENO_SPECS: Ya existe un terreno publicado con la misma ubicación, superficie (m²) y precio.'
                USING ERRCODE = '23505';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_exact_duplicate_terreno ON public.properties;
CREATE TRIGGER trg_prevent_exact_duplicate_terreno
    BEFORE INSERT OR UPDATE ON public.properties
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_exact_duplicate_terreno();

-- 4. RPC de evaluación detallada (block / warn) solo para service_role
CREATE OR REPLACE FUNCTION public.check_terreno_duplicates(
    p_exclude_id UUID,
    p_title TEXT,
    p_location TEXT,
    p_municipio_clave TEXT,
    p_colonia TEXT,
    p_sqft NUMERIC,
    p_price NUMERIC,
    p_latitude DOUBLE PRECISION,
    p_longitude DOUBLE PRECISION
)
RETURNS TABLE (
    match_id UUID,
    match_agent_id UUID,
    match_title TEXT,
    match_location TEXT,
    match_price NUMERIC,
    match_sqft NUMERIC,
    distance_meters DOUBLE PRECISION,
    severity TEXT,
    reason TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_title TEXT := lower(trim(COALESCE(p_title, '')));
    v_loc TEXT := lower(trim(COALESCE(p_location, '')));
    v_mun TEXT := trim(COALESCE(p_municipio_clave, ''));
    v_colonia TEXT := lower(trim(COALESCE(p_colonia, '')));
    v_sqft NUMERIC := COALESCE(p_sqft, 0);
    v_price NUMERIC := COALESCE(p_price, 0);
BEGIN
    RETURN QUERY
    WITH candidates AS (
        SELECT
            p.id,
            p.agent_id,
            p.title,
            p.location,
            p.price,
            CASE
                WHEN COALESCE(p.features->>'sqft', '') ~ '^\d+(\.\d+)?$' THEN (p.features->>'sqft')::NUMERIC
                ELSE 0
            END AS sqft,
            lower(trim(COALESCE(p.features->>'colonia', ''))) AS colonia_norm,
            lower(trim(COALESCE(p.title, ''))) AS title_norm,
            lower(trim(COALESCE(p.location, ''))) AS loc_norm,
            p.municipio_clave,
            CASE
                WHEN p_latitude IS NOT NULL AND p_longitude IS NOT NULL
                     AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL
                THEN public.haversine_meters(p_latitude, p_longitude, p.latitude, p.longitude)
                ELSE NULL
            END AS dist_m
        FROM public.properties p
        WHERE lower(COALESCE(p.property_type, '')) = 'terreno'
          AND p.status IN ('active', 'draft')
          AND (p_exclude_id IS NULL OR p.id <> p_exclude_id)
    ),
    scored AS (
        SELECT
            c.id,
            c.agent_id,
            c.title,
            c.location,
            c.price,
            c.sqft,
            c.dist_m,
            CASE
                WHEN c.dist_m IS NOT NULL AND c.dist_m <= 15.0 THEN 'block'
                WHEN v_loc <> '' AND c.loc_norm = v_loc AND v_sqft > 0 AND c.sqft = v_sqft AND v_price > 0 AND c.price = v_price THEN 'block'
                WHEN v_title <> '' AND v_loc <> '' AND c.title_norm = v_title AND c.loc_norm = v_loc THEN 'block'
                WHEN c.dist_m IS NOT NULL AND c.dist_m > 15.0 AND c.dist_m <= 60.0 THEN 'warn'
                WHEN v_mun <> '' AND c.municipio_clave = v_mun AND v_colonia <> '' AND c.colonia_norm = v_colonia
                     AND v_sqft > 0 AND c.sqft > 0 AND abs(c.sqft - v_sqft) / v_sqft <= 0.05 THEN 'warn'
                ELSE NULL
            END AS sev,
            CASE
                WHEN c.dist_m IS NOT NULL AND c.dist_m <= 15.0 THEN 'Mismas coordenadas GPS (≤ 15m)'
                WHEN v_loc <> '' AND c.loc_norm = v_loc AND v_sqft > 0 AND c.sqft = v_sqft AND v_price > 0 AND c.price = v_price THEN 'Misma ubicación, superficie (m²) y precio'
                WHEN v_title <> '' AND v_loc <> '' AND c.title_norm = v_title AND c.loc_norm = v_loc THEN 'Mismo título y ubicación'
                WHEN c.dist_m IS NOT NULL AND c.dist_m > 15.0 AND c.dist_m <= 60.0 THEN 'Terreno muy cercano (15–60m, posible lote contiguo o duplicado)'
                WHEN v_mun <> '' AND c.municipio_clave = v_mun AND v_colonia <> '' AND c.colonia_norm = v_colonia
                     AND v_sqft > 0 AND c.sqft > 0 AND abs(c.sqft - v_sqft) / v_sqft <= 0.05 THEN 'Misma colonia y superficie similar (±5%)'
                ELSE NULL
            END AS rsn
        FROM candidates c
    )
    SELECT
        s.id,
        s.agent_id,
        s.title,
        s.location,
        s.price,
        s.sqft,
        s.dist_m,
        s.sev,
        s.rsn
    FROM scored s
    WHERE s.sev IS NOT NULL
    ORDER BY
        CASE s.sev WHEN 'block' THEN 0 ELSE 1 END,
        s.dist_m ASC NULLS LAST
    LIMIT 5;
END;
$$;

REVOKE ALL ON FUNCTION public.check_terreno_duplicates(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, DOUBLE PRECISION, DOUBLE PRECISION) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_terreno_duplicates(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, DOUBLE PRECISION, DOUBLE PRECISION) TO service_role;
