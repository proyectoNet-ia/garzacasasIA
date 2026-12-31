import { createClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'
import { AdminSidebar } from '@/components/admin/AdminSidebar'

export default async function AdminLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const supabase = await createClient()

    const { data: { user } } = await supabase.auth.getUser()

    if (!user) redirect('/login')

    const [{ data: profile }, { count: pendingTicketsCount }] = await Promise.all([
        supabase
            .from('profiles')
            .select('role, full_name')
            .eq('id', user.id)
            .single(),
        supabase
            .from('support_tickets')
            .select('id', { count: 'exact', head: true })
            .in('status', ['open', 'in_progress']),
    ])

    if (profile?.role !== 'admin') {
        redirect('/dashboard')
    }

    return (
        <div className="flex flex-col lg:flex-row h-screen bg-zinc-50 overflow-hidden">
            <AdminSidebar
                fullName={profile?.full_name ?? null}
                email={user.email}
                initialPendingTicketsCount={pendingTicketsCount || 0}
            />

            {/* Main Content */}
            <main className="flex-1 overflow-y-auto text-zinc-900">
                {children}
            </main>
        </div>
    )
}
