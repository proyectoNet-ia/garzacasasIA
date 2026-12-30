-- ============================================================================
-- Anti-abuso Plan Gratis: Unicidad de teléfono/WhatsApp + huella histórica
-- Idempotente. No rompe cuentas existentes ni bloquea ediciones de bio/avatar.
-- ============================================================================

-- 1. Normalizador de teléfono a últimos 10 dígitos (MX / US)
CREATE OR REPLACE FUNCTION public.normalize_phone_last10(raw TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    digits TEXT;
BEGIN
    IF raw IS NULL THEN
        RETURN NULL;
    END IF;
    digits := regexp_replace(raw, '\D', '', 'g');
    IF length(digits) < 10 THEN
        RETURN NULL;
    END IF;
    RETURN right(digits, 10);
END;
$$;

-- 2. Trigger de unicidad en phone y whatsapp (excluye admin)
CREATE OR REPLACE FUNCTION public.enforce_unique_agent_phones()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_new_phone TEXT;
    v_old_phone TEXT;
    v_new_wa TEXT;
    v_old_wa TEXT;
BEGIN
    IF COALESCE(NEW.role, 'agent') = 'admin' THEN
        RETURN NEW;
    END IF;

    v_new_phone := public.normalize_phone_last10(NEW.phone);
    v_new_wa := public.normalize_phone_last10(NEW.whatsapp);

    IF TG_OP = 'UPDATE' THEN
        v_old_phone := public.normalize_phone_last10(OLD.phone);
        v_old_wa := public.normalize_phone_last10(OLD.whatsapp);
    ELSE
        v_old_phone := NULL;
        v_old_wa := NULL;
    END IF;

    -- Validar teléfono solo en INSERT o si cambió el número normalizado
    IF v_new_phone IS NOT NULL AND (TG_OP = 'INSERT' OR v_new_phone IS DISTINCT FROM v_old_phone) THEN
        IF EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id <> NEW.id
              AND COALESCE(p.role, 'agent') <> 'admin'
              AND (
                  public.normalize_phone_last10(p.phone) = v_new_phone
                  OR public.normalize_phone_last10(p.whatsapp) = v_new_phone
              )
        ) THEN
            RAISE EXCEPTION 'PHONE_ALREADY_IN_USE: Este número de teléfono ya está registrado en otra cuenta.'
                USING ERRCODE = '23505';
        END IF;
    END IF;

    -- Validar WhatsApp solo en INSERT o si cambió el número normalizado
    IF v_new_wa IS NOT NULL AND (TG_OP = 'INSERT' OR v_new_wa IS DISTINCT FROM v_old_wa) THEN
        IF EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id <> NEW.id
              AND COALESCE(p.role, 'agent') <> 'admin'
              AND (
                  public.normalize_phone_last10(p.phone) = v_new_wa
                  OR public.normalize_phone_last10(p.whatsapp) = v_new_wa
              )
        ) THEN
            RAISE EXCEPTION 'WHATSAPP_ALREADY_IN_USE: Este número de WhatsApp ya está registrado en otra cuenta.'
                USING ERRCODE = '23505';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_unique_agent_phones ON public.profiles;
CREATE TRIGGER trg_enforce_unique_agent_phones
    BEFORE INSERT OR UPDATE OF phone, whatsapp ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_unique_agent_phones();

-- 3. Tabla histórica de huellas de plan gratuito (solo accesible via service_role)
CREATE TABLE IF NOT EXISTS public.free_plan_claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email_hash TEXT,
    phone_hash TEXT,
    original_user_id UUID,
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.free_plan_claims ENABLE ROW LEVEL SECURITY;

-- Sin políticas para anon/authenticated: solo service_role puede leer/escribir
DROP POLICY IF EXISTS "No public access to free_plan_claims" ON public.free_plan_claims;

CREATE UNIQUE INDEX IF NOT EXISTS idx_free_plan_claims_email_hash
    ON public.free_plan_claims(email_hash)
    WHERE email_hash IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_free_plan_claims_phone_hash
    ON public.free_plan_claims(phone_hash)
    WHERE phone_hash IS NOT NULL;

-- 4. RPC de validación de elegibilidad de registro (solo service_role)
CREATE OR REPLACE FUNCTION public.check_signup_eligibility(
    p_email TEXT,
    p_email_hash TEXT,
    p_phone_last10 TEXT,
    p_phone_hash TEXT
)
RETURNS TABLE (
    eligible BOOLEAN,
    reason_code TEXT,
    message TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- A) Revisar huella histórica de plan gratuito (sobrevive a borrado de cuenta)
    IF (p_email_hash IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.free_plan_claims WHERE email_hash = p_email_hash
        ))
       OR (p_phone_hash IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.free_plan_claims WHERE phone_hash = p_phone_hash
        ))
    THEN
        RETURN QUERY SELECT
            FALSE::BOOLEAN,
            'FREE_PLAN_ALREADY_CLAIMED'::TEXT,
            'Este correo o teléfono ya utilizó un periodo gratuito. Contrata un plan o inicia sesión.'::TEXT;
        RETURN;
    END IF;

    -- B) Revisar cuentas activas por email
    IF p_email IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.profiles
        WHERE lower(email) = lower(p_email)
          AND COALESCE(role, 'agent') <> 'admin'
    ) THEN
        RETURN QUERY SELECT
            FALSE::BOOLEAN,
            'EMAIL_ALREADY_REGISTERED'::TEXT,
            'Este correo ya está registrado. Inicia sesión o recupera tu contraseña.'::TEXT;
        RETURN;
    END IF;

    -- C) Revisar cuentas activas por teléfono o WhatsApp normalizado
    IF p_phone_last10 IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.profiles
        WHERE COALESCE(role, 'agent') <> 'admin'
          AND (
              public.normalize_phone_last10(phone) = p_phone_last10
              OR public.normalize_phone_last10(whatsapp) = p_phone_last10
          )
    ) THEN
        RETURN QUERY SELECT
            FALSE::BOOLEAN,
            'PHONE_ALREADY_REGISTERED'::TEXT,
            'Este número de teléfono o WhatsApp ya está registrado en otra cuenta.'::TEXT;
        RETURN;
    END IF;

    RETURN QUERY SELECT TRUE::BOOLEAN, 'OK'::TEXT, 'Elegible'::TEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.check_signup_eligibility(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_signup_eligibility(TEXT, TEXT, TEXT, TEXT) TO service_role;
