export const PUBLIC_AGENT_COLUMNS =
    'id, full_name, company_name, avatar_url, bio, phone, whatsapp, role, is_unlimited, subscription_plan, subscription_status, subscription_expires_at, created_at'

function isMissingViewError(error: any): boolean {
    if (!error) return false
    return error.code === '42P01' || error.code === 'PGRST205'
}

/**
 * Obtiene perfiles públicos de agentes en lote desde la vista `public_agent_profiles`
 * (sin exponer email, datos de PayPal ni cuentas suspendidas).
 */
export async function fetchPublicAgentsByIds(
    supabase: any,
    ids: string[]
): Promise<Record<string, any>> {
    const uniqueIds = Array.from(new Set(ids.filter((id): id is string => typeof id === 'string' && id.length > 0)))
    if (uniqueIds.length === 0) return {}

    let { data, error } = await supabase
        .from('public_agent_profiles')
        .select(PUBLIC_AGENT_COLUMNS)
        .in('id', uniqueIds)

    if (error && isMissingViewError(error)) {
        const fallback = await supabase
            .from('profiles')
            .select(PUBLIC_AGENT_COLUMNS)
            .in('id', uniqueIds)
        data = fallback.data
        error = fallback.error
    }

    if (error || !data) {
        return {}
    }

    return data.reduce((acc: Record<string, any>, row: any) => {
        acc[row.id] = row
        return acc
    }, {})
}

/**
 * Obtiene el perfil público de un agente desde `public_agent_profiles`.
 */
export async function fetchPublicAgentById(
    supabase: any,
    id: string
): Promise<any | null> {
    if (!id) return null

    let { data, error } = await supabase
        .from('public_agent_profiles')
        .select(PUBLIC_AGENT_COLUMNS)
        .eq('id', id)
        .maybeSingle()

    if (error && isMissingViewError(error)) {
        const fallback = await supabase
            .from('profiles')
            .select(PUBLIC_AGENT_COLUMNS)
            .eq('id', id)
            .maybeSingle()
        data = fallback.data
        error = fallback.error
    }

    if (error) return null
    return data || null
}
