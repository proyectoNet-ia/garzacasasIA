-- ============================================================================
-- Auditoría #2: Índices compuestos para catálogo, dashboard y notificaciones
-- Idempotente.
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_properties_active_catalog
    ON public.properties (priority_tier DESC, created_at DESC)
    WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_properties_agent_status
    ON public.properties (agent_id, status);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
    ON public.notifications (user_id, created_at DESC);
