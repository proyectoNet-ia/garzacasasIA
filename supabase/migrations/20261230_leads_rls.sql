-- Políticas RLS e índice para captura y consulta de leads
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_leads_agent_created_at
    ON public.leads(agent_id, created_at DESC);

DROP POLICY IF EXISTS "Anyone can create property leads" ON public.leads;
CREATE POLICY "Anyone can create property leads"
    ON public.leads
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (
        property_id IS NOT NULL
        AND agent_id IS NOT NULL
        AND length(trim(client_name)) > 0
    );

DROP POLICY IF EXISTS "Agents view own leads" ON public.leads;
CREATE POLICY "Agents view own leads"
    ON public.leads
    FOR SELECT
    TO authenticated
    USING (auth.uid() = agent_id);

DROP POLICY IF EXISTS "Admin view all leads" ON public.leads;
CREATE POLICY "Admin view all leads"
    ON public.leads
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role = 'admin'
        )
    );
