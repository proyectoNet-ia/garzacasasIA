-- ============================================================================
-- Moderación de propiedades por Super Admin
-- Permite al agente editar una propiedad bloqueada, pero impide reactivarla
-- hasta que un administrador la apruebe explícitamente.
-- Idempotente.
-- ============================================================================

ALTER TABLE public.properties
    ADD COLUMN IF NOT EXISTS moderation_status TEXT DEFAULT 'approved'
        CHECK (moderation_status IN ('approved', 'blocked')),
    ADD COLUMN IF NOT EXISTS moderation_reason TEXT,
    ADD COLUMN IF NOT EXISTS moderation_ticket_id UUID REFERENCES public.support_tickets(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS moderated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_properties_moderation_status
    ON public.properties (moderation_status)
    WHERE moderation_status = 'blocked';

CREATE OR REPLACE FUNCTION public.guard_property_moderation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_service BOOLEAN := (current_setting('role', true) = 'service_role');
    v_is_admin BOOLEAN := FALSE;
BEGIN
    IF v_is_service THEN
        RETURN NEW;
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'
          AND COALESCE(status, 'active') <> 'suspended'
    ) INTO v_is_admin;

    IF v_is_admin THEN
        RETURN NEW;
    END IF;

    -- Un agente no puede alterar campos de moderación ni reactivar una propiedad bloqueada
    IF TG_OP = 'INSERT' THEN
        NEW.moderation_status := 'approved';
        NEW.moderation_reason := NULL;
        NEW.moderation_ticket_id := NULL;
        NEW.moderated_at := NULL;
        NEW.moderated_by := NULL;
        RETURN NEW;
    END IF;

    IF OLD.moderation_status = 'blocked' THEN
        NEW.status := 'draft';
        NEW.moderation_status := OLD.moderation_status;
        NEW.moderation_reason := OLD.moderation_reason;
        NEW.moderation_ticket_id := OLD.moderation_ticket_id;
        NEW.moderated_at := OLD.moderated_at;
        NEW.moderated_by := OLD.moderated_by;
    ELSE
        NEW.moderation_status := OLD.moderation_status;
        NEW.moderation_reason := OLD.moderation_reason;
        NEW.moderation_ticket_id := OLD.moderation_ticket_id;
        NEW.moderated_at := OLD.moderated_at;
        NEW.moderated_by := OLD.moderated_by;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_property_moderation ON public.properties;
CREATE TRIGGER trg_guard_property_moderation
    BEFORE INSERT OR UPDATE ON public.properties
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_property_moderation();
