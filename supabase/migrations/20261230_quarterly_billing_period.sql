-- ============================================================================
-- Soporte de periodo de facturación TRIMESTRAL (monthly | quarterly | yearly)
-- Idempotente. Fecha: 2026-12-30
-- ============================================================================

BEGIN;

ALTER TABLE public.subscriptions_config
ADD COLUMN IF NOT EXISTS quarterly_price NUMERIC DEFAULT 0;

-- Inicializar precio trimestral (3 meses sin descuento) solo donde aún no está definido
UPDATE public.subscriptions_config
SET quarterly_price = ROUND(COALESCE(monthly_price, 0) * 3)
WHERE COALESCE(quarterly_price, 0) = 0
  AND COALESCE(monthly_price, 0) > 0;

ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_billing_period_check;
ALTER TABLE public.payments ADD CONSTRAINT payments_billing_period_check
    CHECK (billing_period IN ('monthly', 'quarterly', 'yearly'));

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
    v_expires_at TIMESTAMPTZ;
BEGIN
    IF p_billing_period = 'yearly' THEN
        v_expires_at := NOW() + INTERVAL '1 year';
    ELSIF p_billing_period = 'quarterly' THEN
        v_expires_at := NOW() + INTERVAL '3 months';
    ELSE
        v_expires_at := NOW() + INTERVAL '1 month';
    END IF;

    UPDATE public.profiles
    SET
        subscription_plan = p_plan_name,
        subscription_status = 'active',
        subscription_expires_at = v_expires_at,
        updated_at = NOW()
    WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_user_subscription_after_payment(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_user_subscription_after_payment(UUID, TEXT, TEXT) TO service_role;

COMMIT;
