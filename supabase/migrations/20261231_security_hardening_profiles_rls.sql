-- ============================================================================
-- Blindaje crítico de seguridad en public.profiles (RLS + Trigger inmutabilidad)
-- Evita auto-promoción a admin, cambio de plan/suscripción o evasión de suspensión
-- desde clientes anon/authenticated. Idempotente.
-- ============================================================================

-- 1. Helper is_admin() con search_path fijo
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin'
    );
END;
$$;

-- 2. Trigger de protección de columnas privilegiadas en INSERT / UPDATE
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Permitir operaciones de servidor (service_role) y consola administrativa SQL
    IF current_setting('request.jwt.claim.role', TRUE) = 'service_role'
       OR current_user IN ('postgres', 'supabase_admin') THEN
        RETURN NEW;
    END IF;

    -- Permitir a administradores reales
    IF public.is_admin() THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        -- Todo auto-registro desde cliente nace como agente Gratis activo
        NEW.role := 'agent';
        NEW.is_unlimited := FALSE;
        NEW.subscription_plan := 'Gratis';
        NEW.subscription_status := 'active';
        NEW.status := 'active';
        NEW.paypal_payer_id := NULL;
        NEW.paypal_subscription_id := NULL;
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF COALESCE(NEW.role, 'agent') IS DISTINCT FROM COALESCE(OLD.role, 'agent')
           OR COALESCE(NEW.is_unlimited, FALSE) IS DISTINCT FROM COALESCE(OLD.is_unlimited, FALSE)
           OR COALESCE(NEW.subscription_plan, 'Gratis') IS DISTINCT FROM COALESCE(OLD.subscription_plan, 'Gratis')
           OR COALESCE(NEW.subscription_status, 'active') IS DISTINCT FROM COALESCE(OLD.subscription_status, 'active')
           OR NEW.subscription_expires_at IS DISTINCT FROM OLD.subscription_expires_at
           OR COALESCE(NEW.status, 'active') IS DISTINCT FROM COALESCE(OLD.status, 'active')
           OR NEW.paypal_payer_id IS DISTINCT FROM OLD.paypal_payer_id
           OR NEW.paypal_subscription_id IS DISTINCT FROM OLD.paypal_subscription_id
        THEN
            RAISE EXCEPTION 'FORBIDDEN_PRIVILEGED_FIELD_UPDATE: No tienes permisos para modificar el rol, plan o estado de suscripción.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_fields
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_profile_privileged_fields();

-- 3. Corregir política UPDATE (la lógica anterior tenía NOT is_admin() invertido)
DROP POLICY IF EXISTS "User Update Own Profile" ON public.profiles;
DROP POLICY IF EXISTS "Users Update Own Profile" ON public.profiles;

CREATE POLICY "Users Update Own Profile"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);
