-- ============================================================================
-- Fase 2A (ejecutar ANTES del deploy): Vista pública segura de perfiles de agentes
-- Expone únicamente columnas públicas necesarias para catálogo, fichas y WhatsApp.
-- Oculta: email, paypal_payer_id, paypal_subscription_id y cuentas suspendidas.
-- Idempotente.
-- ============================================================================

CREATE OR REPLACE VIEW public.public_agent_profiles
WITH (security_invoker = false)
AS
SELECT
    id,
    full_name,
    company_name,
    avatar_url,
    bio,
    phone,
    whatsapp,
    role,
    is_unlimited,
    subscription_plan,
    subscription_status,
    subscription_expires_at,
    created_at,
    updated_at
FROM public.profiles
WHERE COALESCE(status, 'active') <> 'suspended';

REVOKE ALL ON public.public_agent_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_agent_profiles TO anon, authenticated, service_role;
