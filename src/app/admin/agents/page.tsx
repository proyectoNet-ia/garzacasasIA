import { createClient, createServiceClient } from '@/lib/supabase-server'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Users, Crown, Building2, UserCheck, Shield, Ban } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { AgentActions } from '@/components/admin/AgentActions'

export const dynamic = 'force-dynamic'

export default async function AdminAgents() {
    const supabase = await createClient()
    const {
        data: { user: currentUser },
    } = await supabase.auth.getUser()

    const serviceSupabase = createServiceClient()

    // Consultas separadas para evitar relación ambigua PostgREST entre profiles y properties (agent_id vs moderated_by)
    const [profilesRes, propertiesRes] = await Promise.all([
        serviceSupabase
            .from('profiles')
            .select('id, full_name, email, role, status, subscription_plan, created_at')
            .in('role', ['agent', 'admin'])
            .order('created_at', { ascending: false }),
        serviceSupabase
            .from('properties')
            .select('agent_id'),
    ])

    let agents = profilesRes.data
    if (profilesRes.error) {
        const fallback = await serviceSupabase
            .from('profiles')
            .select('id, full_name, email, role, subscription_plan, created_at')
            .in('role', ['agent', 'admin'])
            .order('created_at', { ascending: false })
        agents = (fallback.data as any) || []
    }

    const propCountByAgent: Record<string, number> = {}
    ;(propertiesRes.data || []).forEach((p: { agent_id: string | null }) => {
        if (p.agent_id) {
            propCountByAgent[p.agent_id] = (propCountByAgent[p.agent_id] || 0) + 1
        }
    })

    const agentsList: any[] = (agents || []).map((a: any) => ({
        ...a,
        properties: [{ count: propCountByAgent[a.id] || 0 }],
    }))

    // Compute summary stats
    const totalAgents = agentsList.filter((a: any) => a.role === 'agent').length
    const totalAdmins = agentsList.filter((a: any) => a.role === 'admin').length
    const totalProperties = agentsList.reduce((sum, a: any) => sum + (a.properties?.[0]?.count || 0), 0)
    const activeUsersCount = agentsList.filter((a: any) => a.status !== 'suspended').length
    const suspendedUsersCount = agentsList.filter((a: any) => a.status === 'suspended').length

    const summaryCards = [
        {
            title: 'Total Agentes',
            value: totalAgents,
            icon: Users,
            color: 'text-blue-600',
            bg: 'bg-blue-50',
        },
        {
            title: 'Super Agentes',
            value: totalAdmins,
            icon: Crown,
            color: 'text-amber-600',
            bg: 'bg-amber-50',
        },
        {
            title: 'Total Propiedades',
            value: totalProperties,
            icon: Building2,
            color: 'text-green-600',
            bg: 'bg-green-50',
        },
        {
            title: suspendedUsersCount > 0 ? `Activos (${suspendedUsersCount} susp.)` : 'Usuarios Activos',
            value: activeUsersCount,
            icon: UserCheck,
            color: 'text-purple-600',
            bg: 'bg-purple-50',
        },
    ]

    return (
        <div className="p-4 lg:p-8 space-y-6 lg:space-y-8">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black text-zinc-900 flex items-center gap-3">
                        <Shield className="h-8 w-8 text-blue-600" />
                        Gestión de Usuarios
                    </h1>
                    <p className="text-zinc-500 mt-1">
                        Administra agentes, permisos, suspensiones y bajas definitivas de la plataforma
                    </p>
                </div>
                <div className="flex items-center gap-2 text-sm text-zinc-500 bg-zinc-100 px-4 py-2 rounded-xl">
                    <Users className="h-4 w-4" />
                    <span className="font-semibold text-zinc-900">{agentsList.length}</span> usuarios registrados
                </div>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {summaryCards.map((card) => {
                    const Icon = card.icon
                    return (
                        <Card key={card.title} className="border-zinc-200 shadow-sm">
                            <CardContent className="p-5">
                                <div className="flex items-center gap-3">
                                    <div className={`h-10 w-10 rounded-xl ${card.bg} flex items-center justify-center shrink-0`}>
                                        <Icon className={`h-5 w-5 ${card.color}`} />
                                    </div>
                                    <div>
                                        <p className="text-2xl font-black text-zinc-900">{card.value}</p>
                                        <p className="text-xs text-zinc-500 font-medium">{card.title}</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    )
                })}
            </div>

            {/* Agents Table */}
            <Card className="border-zinc-200 shadow-sm overflow-hidden">
                <CardHeader className="border-b border-zinc-100 bg-zinc-50/50">
                    <CardTitle className="text-zinc-900 flex items-center gap-2">
                        <Users className="h-5 w-5" />
                        Lista de Usuarios
                        <Badge variant="secondary" className="ml-2 text-xs">
                            {agentsList.length} total
                        </Badge>
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {agentsList.length === 0 ? (
                        <div className="text-center py-16">
                            <Users className="h-12 w-12 mx-auto text-zinc-200 mb-4" />
                            <p className="text-zinc-500 font-medium">No hay usuarios registrados aún.</p>
                            <p className="text-zinc-400 text-sm mt-1">Los agentes aparecerán aquí cuando se registren.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b border-zinc-100 bg-zinc-50/30">
                                        <th className="text-left py-3.5 px-6 text-xs font-bold text-zinc-500 uppercase tracking-wider">
                                            Agente
                                        </th>
                                        <th className="text-left py-3.5 px-6 text-xs font-bold text-zinc-500 uppercase tracking-wider">
                                            Email
                                        </th>
                                        <th className="text-left py-3.5 px-6 text-xs font-bold text-zinc-500 uppercase tracking-wider">
                                            Rol / Plan
                                        </th>
                                        <th className="text-left py-3.5 px-6 text-xs font-bold text-zinc-500 uppercase tracking-wider">
                                            Propiedades
                                        </th>
                                        <th className="text-left py-3.5 px-6 text-xs font-bold text-zinc-500 uppercase tracking-wider">
                                            Estado
                                        </th>
                                        <th className="text-right py-3.5 px-6 text-xs font-bold text-zinc-500 uppercase tracking-wider">
                                            Acciones
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-100">
                                    {agentsList.map((agent: any) => {
                                        const isSuspended = agent.status === 'suspended'
                                        const isSelf = currentUser?.id === agent.id
                                        const propertiesCount = agent.properties?.[0]?.count || 0

                                        return (
                                            <tr
                                                key={agent.id}
                                                className={`hover:bg-zinc-50 transition-colors ${
                                                    isSuspended
                                                        ? 'bg-red-50/30 opacity-80'
                                                        : agent.role === 'admin'
                                                        ? 'bg-amber-50/40'
                                                        : ''
                                                }`}
                                            >
                                                {/* Agent Info */}
                                                <td className="py-4 px-6">
                                                    <div className="flex items-center gap-3">
                                                        <div
                                                            className={`h-10 w-10 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0 ${
                                                                isSuspended
                                                                    ? 'bg-zinc-400'
                                                                    : agent.role === 'admin'
                                                                    ? 'bg-amber-500'
                                                                    : 'bg-blue-600'
                                                            }`}
                                                        >
                                                            {agent.full_name?.charAt(0)?.toUpperCase() ||
                                                                agent.email?.charAt(0)?.toUpperCase() ||
                                                                '?'}
                                                        </div>
                                                        <div>
                                                            <p className="font-semibold text-zinc-900 flex items-center gap-1.5 text-sm">
                                                                {agent.full_name || 'Sin nombre'}
                                                                {agent.role === 'admin' && (
                                                                    <Crown className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
                                                                )}
                                                                {isSelf && (
                                                                    <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-zinc-200 text-zinc-700">
                                                                        Tú
                                                                    </span>
                                                                )}
                                                            </p>
                                                            <p className="text-xs text-zinc-400 font-mono">
                                                                {agent.id.slice(0, 12)}…
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* Email */}
                                                <td className="py-4 px-6 text-sm text-zinc-600">
                                                    {agent.email || 'N/A'}
                                                </td>

                                                {/* Role Badge */}
                                                <td className="py-4 px-6">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <Badge
                                                            variant={agent.role === 'admin' ? 'default' : 'outline'}
                                                            className={`gap-1 text-xs ${
                                                                agent.role === 'admin'
                                                                    ? 'bg-amber-500 hover:bg-amber-600 border-0'
                                                                    : 'border-zinc-300 text-zinc-600'
                                                            }`}
                                                        >
                                                            {agent.role === 'admin' ? (
                                                                <>
                                                                    <Crown className="h-3 w-3" /> Super Agente
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Users className="h-3 w-3" /> Agente
                                                                </>
                                                            )}
                                                        </Badge>
                                                        {agent.role !== 'admin' && agent.subscription_plan && (
                                                            <Badge
                                                                variant="secondary"
                                                                className="text-[10px] bg-blue-50 text-blue-700 border border-blue-100"
                                                            >
                                                                {agent.subscription_plan}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </td>

                                                {/* Properties Count */}
                                                <td className="py-4 px-6">
                                                    <div className="flex items-center gap-2 text-sm">
                                                        <Building2 className="h-4 w-4 text-zinc-400" />
                                                        <span className="font-bold text-zinc-900">
                                                            {propertiesCount}
                                                        </span>
                                                        <span className="text-zinc-400 text-xs">propiedades</span>
                                                    </div>
                                                </td>

                                                {/* Status */}
                                                <td className="py-4 px-6">
                                                    {isSuspended ? (
                                                        <Badge
                                                            variant="secondary"
                                                            className="bg-red-100 text-red-700 border-red-200 text-xs gap-1"
                                                        >
                                                            <Ban className="h-3 w-3" />
                                                            Suspendido
                                                        </Badge>
                                                    ) : (
                                                        <Badge
                                                            variant="secondary"
                                                            className="bg-green-100 text-green-700 border-green-200 text-xs gap-1"
                                                        >
                                                            <div className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
                                                            Activo
                                                        </Badge>
                                                    )}
                                                </td>

                                                {/* Actions */}
                                                <td className="py-4 px-6 text-right">
                                                    <AgentActions
                                                        agentId={agent.id}
                                                        agentName={agent.full_name || agent.email || 'Agente'}
                                                        currentRole={agent.role}
                                                        currentStatus={agent.status}
                                                        propertiesCount={propertiesCount}
                                                        isSelf={isSelf}
                                                    />
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
