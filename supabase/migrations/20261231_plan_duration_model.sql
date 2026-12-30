-- ============================================================================
-- Modelo por DURACIÓN: PLAN GRATIS (3 Meses) · PLAN PRO (3 Meses) · PLAN ANUAL (12 Meses)
-- subscriptions_config.monthly_price pasa a significar "precio del periodo completo".
-- Idempotente. Requiere 20261230_quarterly_billing_period.sql aplicada antes.
-- ============================================================================

BEGIN;

-- 1. Conversión de datos (solo la primera vez, cuando duration_months aún no existe)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'subscriptions_config' AND column_name = 'duration_months'
    ) THEN
        ALTER TABLE public.subscriptions_config ADD COLUMN duration_months INT;

        -- Fila ANUAL: copia de Pro con precio anual y 12 meses
        INSERT INTO public.subscriptions_config (
            name, monthly_price, description, priority, features,
            properties_limit, images_per_property, is_popular,
            has_ai_analysis, has_priority_support, cta_type, cta_label, duration_months
        )
        SELECT
            'Anual',
            CASE WHEN COALESCE(yearly_price, 0) > 0 THEN yearly_price ELSE COALESCE(monthly_price, 0) * 10 END,
            description, COALESCE(priority, 2) + 1, features,
            properties_limit, images_per_property, FALSE,
            has_ai_analysis, has_priority_support, 'checkout', 'Empezar ahora', 12
        FROM public.subscriptions_config
        WHERE name = 'Pro'
          AND NOT EXISTS (SELECT 1 FROM public.subscriptions_config WHERE name = 'Anual')
        LIMIT 1;

        -- Pro: precio del periodo = precio trimestral (o mensual x3)
        UPDATE public.subscriptions_config
        SET monthly_price = CASE WHEN COALESCE(quarterly_price, 0) > 0 THEN quarterly_price ELSE COALESCE(monthly_price, 0) * 3 END,
            duration_months = 3
        WHERE name = 'Pro';

        UPDATE public.subscriptions_config SET duration_months = 3 WHERE name = 'Gratis';
        UPDATE public.subscriptions_config SET duration_months = 3 WHERE duration_months IS NULL;
    END IF;
END $$;

ALTER TABLE public.subscriptions_config ALTER COLUMN duration_months SET DEFAULT 3;

-- 2. Vigencia al pagar: usa duration_months del plan (fallback a billing_period)
CREATE OR REPLACE FUNCTION public.update_user_subscription_after_payment(
    p_user_id UUID,
    p_plan_name TEXT,
    p_billing_period TEXT DEFAULT 'monthly'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_months INT;
    v_expires_at TIMESTAMPTZ;
BEGIN
    SELECT duration_months INTO v_months
    FROM public.subscriptions_config WHERE name = p_plan_name LIMIT 1;

    IF v_months IS NULL OR v_months < 1 THEN
        v_months := CASE p_billing_period WHEN 'yearly' THEN 12 WHEN 'quarterly' THEN 3 ELSE 1 END;
    END IF;

    v_expires_at := NOW() + make_interval(months => v_months);

    UPDATE public.profiles
    SET subscription_plan = p_plan_name,
        subscription_status = 'active',
        subscription_expires_at = v_expires_at,
        updated_at = NOW()
    WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_user_subscription_after_payment(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_user_subscription_after_payment(UUID, TEXT, TEXT) TO service_role;

-- 3. Gratis con vencimiento: nuevos perfiles reciben 3 meses
CREATE OR REPLACE FUNCTION public.set_free_plan_expiration()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_months INT;
BEGIN
    IF NEW.subscription_expires_at IS NULL
       AND COALESCE(NEW.subscription_plan, 'Gratis') = 'Gratis'
       AND COALESCE(NEW.role, 'agent') <> 'admin' THEN
        SELECT COALESCE(duration_months, 3) INTO v_months
        FROM public.subscriptions_config WHERE name = 'Gratis' LIMIT 1;
        NEW.subscription_expires_at := NOW() + make_interval(months => COALESCE(v_months, 3));
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_free_plan_expiration ON public.profiles;
CREATE TRIGGER trg_set_free_plan_expiration
    BEFORE INSERT ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_free_plan_expiration();

-- Usuarios Gratis existentes: 3 meses de gracia desde hoy (no se bloquean de inmediato)
UPDATE public.profiles
SET subscription_expires_at = NOW() + INTERVAL '3 months'
WHERE COALESCE(subscription_plan, 'Gratis') = 'Gratis'
  AND subscription_expires_at IS NULL
  AND role IS DISTINCT FROM 'admin'
  AND COALESCE(is_unlimited, FALSE) = FALSE;

-- 4. Límites: Gratis vencido => cupo 0 (bloquea crear propiedades, no oculta las existentes)
CREATE OR REPLACE FUNCTION public.get_agent_plan_limits(p_agent_id UUID)
RETURNS TABLE (
    plan_name TEXT,
    properties_limit INT,
    images_per_property INT,
    priority_tier INT,
    has_ai_analysis BOOLEAN,
    has_advanced_stats BOOLEAN,
    has_priority_support BOOLEAN,
    has_featured_badge BOOLEAN,
    is_unlimited BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID := auth.uid();
    v_is_caller_admin BOOLEAN := FALSE;
    v_profile public.profiles%ROWTYPE;
    v_plan_name TEXT;
    v_cfg public.subscriptions_config%ROWTYPE;
BEGIN
    IF v_caller_id IS NOT NULL AND v_caller_id <> p_agent_id THEN
        SELECT EXISTS (
            SELECT 1 FROM public.profiles WHERE id = v_caller_id AND role = 'admin'
        ) INTO v_is_caller_admin;
        IF NOT v_is_caller_admin THEN
            RAISE EXCEPTION 'Acceso no autorizado a límites de otro agente';
        END IF;
    END IF;

    SELECT * INTO v_profile FROM public.profiles WHERE id = p_agent_id;

    IF v_profile.role = 'admin' OR COALESCE(v_profile.is_unlimited, FALSE) = TRUE THEN
        RETURN QUERY SELECT 'Ilimitado'::TEXT, 999999::INT, 999999::INT, 3::INT,
            TRUE, TRUE, TRUE, TRUE, TRUE;
        RETURN;
    END IF;

    v_plan_name := COALESCE(v_profile.subscription_plan, 'Gratis');

    -- Plan de pago vencido => pasa a Gratis (con vencimiento en el pasado)
    IF v_plan_name <> 'Gratis'
       AND v_profile.subscription_expires_at IS NOT NULL
       AND v_profile.subscription_expires_at < NOW() THEN
        UPDATE public.profiles
        SET subscription_plan = 'Gratis', subscription_status = 'expired', updated_at = NOW()
        WHERE id = p_agent_id;
        v_plan_name := 'Gratis';
    END IF;

    -- Gratis vencido => cupo 0
    IF v_plan_name = 'Gratis'
       AND v_profile.subscription_expires_at IS NOT NULL
       AND v_profile.subscription_expires_at < NOW() THEN
        IF v_profile.subscription_status IS DISTINCT FROM 'expired' THEN
            UPDATE public.profiles SET subscription_status = 'expired', updated_at = NOW()
            WHERE id = p_agent_id;
        END IF;
        RETURN QUERY SELECT 'Gratis'::TEXT, 0::INT, 0::INT, 1::INT,
            FALSE, FALSE, FALSE, FALSE, FALSE;
        RETURN;
    END IF;

    SELECT * INTO v_cfg FROM public.subscriptions_config WHERE name = v_plan_name LIMIT 1;

    IF FOUND THEN
        RETURN QUERY SELECT
            v_cfg.name::TEXT,
            COALESCE(v_cfg.properties_limit, 5)::INT,
            COALESCE(v_cfg.images_per_property, 3)::INT,
            COALESCE(v_cfg.priority, 1)::INT,
            COALESCE(v_cfg.has_ai_analysis, FALSE)::BOOLEAN,
            COALESCE(v_cfg.has_ai_analysis, FALSE)::BOOLEAN,
            COALESCE(v_cfg.has_priority_support, FALSE)::BOOLEAN,
            COALESCE(v_cfg.is_popular, FALSE)::BOOLEAN,
            (COALESCE(v_cfg.properties_limit, 5) >= 999999)::BOOLEAN;
        RETURN;
    END IF;

    IF v_plan_name IN ('Pro', 'Anual') THEN
        RETURN QUERY SELECT v_plan_name::TEXT, 50::INT, 15::INT, 2::INT, TRUE, TRUE, TRUE, TRUE, FALSE;
        RETURN;
    ELSIF v_plan_name IN ('Platino', 'Enterprise') THEN
        RETURN QUERY SELECT v_plan_name::TEXT, 999999::INT, 999999::INT, 3::INT, TRUE, TRUE, TRUE, TRUE, TRUE;
        RETURN;
    END IF;

    RETURN QUERY SELECT 'Gratis'::TEXT, 5::INT, 3::INT, 1::INT,
        FALSE::BOOLEAN, FALSE::BOOLEAN, FALSE::BOOLEAN, FALSE::BOOLEAN, FALSE::BOOLEAN;
    RETURN;
END;
$$;

CREATE OR REPLACE FUNCTION public.check_property_limit(p_agent_id UUID)
RETURNS TABLE (
    can_create BOOLEAN,
    current_count INT,
    max_limit INT,
    message TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_current_count INT;
    v_limits RECORD;
BEGIN
    SELECT * INTO v_limits FROM public.get_agent_plan_limits(p_agent_id) LIMIT 1;

    SELECT COUNT(*)::INT INTO v_current_count
    FROM public.properties
    WHERE agent_id = p_agent_id AND status IN ('active', 'draft');

    IF v_limits.is_unlimited THEN
        RETURN QUERY SELECT TRUE::BOOLEAN, v_current_count, 999999::INT, 'Sin límite de propiedades'::TEXT;
        RETURN;
    END IF;

    IF v_limits.properties_limit <= 0 THEN
        RETURN QUERY SELECT FALSE::BOOLEAN, v_current_count, 0::INT,
            'Tu periodo de prueba gratuito terminó. Contrata un plan para seguir publicando propiedades.'::TEXT;
        RETURN;
    END IF;

    IF v_current_count < v_limits.properties_limit THEN
        RETURN QUERY SELECT TRUE::BOOLEAN, v_current_count, v_limits.properties_limit,
            format('Puedes crear %s propiedades más', v_limits.properties_limit - v_current_count)::TEXT;
    ELSE
        RETURN QUERY SELECT FALSE::BOOLEAN, v_current_count, v_limits.properties_limit,
            format('Has alcanzado el límite de %s propiedades del plan %s. Actualiza tu plan para continuar.', v_limits.properties_limit, v_limits.plan_name)::TEXT;
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.get_agent_plan_limits(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_agent_plan_limits(UUID) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.check_property_limit(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_property_limit(UUID) TO authenticated, service_role;

COMMIT;
