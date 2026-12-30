-- ============================================================================
-- Fase 2B (ejecutar DESPUÉS del deploy en Vercel): Cerrar SELECT público en profiles
-- A partir de este momento, el frontend público consulta public.public_agent_profiles.
-- Solo el dueño (auth.uid() = id) o un admin pueden leer su fila directa en profiles.
-- Idempotente.
-- ============================================================================

DROP POLICY IF EXISTS "Public Read Profiles" ON public.profiles;
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Public View Agent Profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users and Admins Read Profiles" ON public.profiles;

CREATE POLICY "Users and Admins Read Profiles"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (auth.uid() = id OR public.is_admin());
