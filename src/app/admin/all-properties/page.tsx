import { createClient, createServiceClient } from '@/lib/supabase-server'
import { AllPropertiesClient, type AdminGlobalProperty } from '@/components/admin/AllPropertiesClient'

export const dynamic = 'force-dynamic'

export default async function AdminAllProperties() {
    const userClient = await createClient()
    const { data: { user } } = await userClient.auth.getUser()

    const serviceSupabase = createServiceClient()

    let { data: rawProperties, error } = await serviceSupabase
        .from('properties')
        .select('id, title, price, location, status, moderation_status, moderation_reason, moderation_ticket_id, main_image_url, images, agent_id, created_at')
        .order('created_at', { ascending: false })
        .limit(100)

    if (error) {
        const fallback = await serviceSupabase
            .from('properties')
            .select('id, title, price, location, status, main_image_url, images, agent_id, created_at')
            .order('created_at', { ascending: false })
            .limit(100)
        rawProperties = fallback.data as any
    }

    const list = rawProperties || []
    const agentIds = Array.from(
        new Set(list.map((p: any) => p.agent_id).filter((id: unknown): id is string => typeof id === 'string' && id.length > 0))
    )

    const profileMap: Record<string, { full_name: string | null; email: string | null }> = {}
    if (agentIds.length > 0) {
        const { data: profilesData } = await serviceSupabase
            .from('profiles')
            .select('id, full_name, email')
            .in('id', agentIds)

        ;(profilesData || []).forEach((prof: any) => {
            profileMap[prof.id] = {
                full_name: prof.full_name || null,
                email: prof.email || null,
            }
        })
    }

    const enriched: AdminGlobalProperty[] = list.map((p: any) => ({
        ...p,
        profiles: p.agent_id ? (profileMap[p.agent_id] || null) : null,
    }))

    return (
        <AllPropertiesClient
            initialProperties={enriched}
            currentAdminId={user?.id || ''}
        />
    )
}
