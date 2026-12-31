'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
    Settings, Users, Building, Building2, FileText, BarChart3,
    User, ArrowLeftRight, ShieldCheck, LifeBuoy, DollarSign,
    Sparkles, Menu, X, Infinity as InfinityIcon
} from 'lucide-react'
import { LogoutButton } from '@/components/auth/LogoutButton'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase-client'
import { cn } from '@/lib/utils'

interface AdminSidebarProps {
    fullName: string | null
    email: string | undefined
    initialPendingTicketsCount?: number
}

interface AdminMenuItem {
    icon: React.ComponentType<{ className?: string }>
    label: string
    href: string
    badge: string | null
    isSpecial?: boolean
    description?: string
}

const MENU_ITEMS: AdminMenuItem[] = [
    { icon: ArrowLeftRight, label: 'Vista Agente', href: '/dashboard', badge: 'Panel', isSpecial: true, description: 'Ir al panel principal' },
    { icon: ShieldCheck, label: 'Resumen', href: '/admin', badge: null, description: 'Vista general' },
    { icon: DollarSign, label: 'Ventas', href: '/admin/sales', badge: null, description: 'Pagos y cierres' },
    { icon: Sparkles, label: 'Paquetes', href: '/admin/packages', badge: null, description: 'Planes y precios' },
    { icon: Building2, label: 'Propiedades', href: '/admin/my-properties', badge: 'Ilimitadas', description: 'Mis inmuebles' },
    { icon: User, label: 'Mi Perfil', href: '/admin/profile', badge: null, description: 'Datos de cuenta' },
    { icon: Users, label: 'Agentes', href: '/admin/agents', badge: null, description: 'Cuentas y roles' },
    { icon: Building, label: 'Catálogo Global', href: '/admin/all-properties', badge: null, description: 'Moderar inmuebles' },
    { icon: FileText, label: 'CMS', href: '/admin/cms', badge: null, description: 'Portada, logos y SEO' },
    { icon: BarChart3, label: 'Analytics', href: '/admin/analytics', badge: null, description: 'Vistas y leads' },
    { icon: Settings, label: 'Configuración', href: '/admin/settings', badge: null, description: 'Contacto y ajustes' },
]

export function AdminSidebar({ fullName, email, initialPendingTicketsCount = 0 }: AdminSidebarProps) {
    const pathname = usePathname()
    const [mobileOpen, setMobileOpen] = useState(false)
    const [pendingTickets, setPendingTickets] = useState(initialPendingTicketsCount)
    const [supabase] = useState(() => createClient())

    useEffect(() => {
        setMobileOpen(false)
    }, [pathname])

    useEffect(() => {
        let active = true
        const fetchPendingCount = async () => {
            const { count } = await supabase
                .from('support_tickets')
                .select('id', { count: 'exact', head: true })
                .in('status', ['open', 'in_progress'])
            if (active && typeof count === 'number') {
                setPendingTickets(count)
            }
        }

        const channel = supabase
            .channel('admin-support-tickets-count')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'support_tickets' },
                () => {
                    fetchPendingCount()
                }
            )
            .subscribe()

        return () => {
            active = false
            supabase.removeChannel(channel)
        }
    }, [supabase])

    const userInitial = fullName?.charAt(0) || email?.charAt(0) || 'A'

    const isRouteActive = (href: string) => {
        if (href === '/admin') return pathname === '/admin'
        if (href === '/dashboard') return false
        return pathname === href || pathname.startsWith(`${href}/`)
    }

    const renderNavContent = (isMobile = false) => (
        <>
            {/* Logo */}
            <div className="p-5 lg:p-6 border-b border-zinc-200 bg-zinc-50/30 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3">
                    <ShieldCheck className="h-6 w-6 text-indigo-600 shrink-0" />
                    <h1 className="text-xl font-black text-zinc-900 tracking-tighter">cPanel Admin</h1>
                </div>
                {isMobile && (
                    <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Cerrar menú"
                        onClick={() => setMobileOpen(false)}
                        className="h-9 w-9 text-zinc-500 hover:text-zinc-900"
                    >
                        <X className="h-5 w-5" />
                    </Button>
                )}
            </div>

            {/* Navigation */}
            <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
                {MENU_ITEMS.map((item) => {
                    const Icon = item.icon
                    const isActive = isRouteActive(item.href)
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                                'flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors group',
                                item.isSpecial
                                    ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 mb-4 border border-indigo-100'
                                    : isActive
                                        ? 'bg-blue-50 text-blue-700 font-bold'
                                        : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                            )}
                        >
                            <div className="flex items-center gap-3 flex-1 min-w-0">
                                <Icon className={cn(
                                    'h-5 w-5 shrink-0',
                                    item.isSpecial
                                        ? 'text-indigo-600'
                                        : isActive
                                            ? 'text-blue-600'
                                            : 'text-zinc-400 group-hover:text-blue-600'
                                )} />
                                <div className="flex flex-col items-start flex-1 min-w-0">
                                    <span className="truncate w-full leading-snug">{item.label}</span>
                                    {item.description && (
                                        <span className={cn(
                                            'text-[10px] font-medium opacity-70 leading-snug mt-0.5 truncate w-full',
                                            item.isSpecial ? 'text-indigo-600' : 'text-zinc-500'
                                        )}>
                                            {item.description}
                                        </span>
                                    )}
                                </div>
                            </div>
                            {item.badge && (
                                <span
                                    title={item.badge === 'Ilimitadas' ? 'Propiedades ilimitadas' : item.badge}
                                    className={cn(
                                        'inline-flex items-center justify-center text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0',
                                        item.isSpecial ? 'bg-indigo-600 text-white' : 'bg-blue-100 text-blue-700'
                                    )}
                                >
                                    {item.badge === 'Ilimitadas' ? (
                                        <InfinityIcon className="h-3.5 w-3.5" />
                                    ) : (
                                        item.badge
                                    )}
                                </span>
                            )}
                        </Link>
                    )
                })}
            </nav>

            {/* Support Danger + User Info & Logout */}
            <div className="p-4 border-t border-zinc-200 space-y-2.5 shrink-0 bg-zinc-50/40">
                <Link
                    href="/admin/support"
                    style={{ borderColor: '#dc2626' }}
                    className={cn(
                        'flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl !border-2 !border-red-600 transition-all group',
                        isRouteActive('/admin/support')
                            ? 'bg-red-100 text-red-950 shadow-sm'
                            : pendingTickets > 0
                              ? 'bg-red-50 text-red-950 hover:bg-red-100 shadow-xs'
                              : 'bg-red-50/70 text-red-900 hover:bg-red-100/80'
                    )}
                >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className={cn(
                            'h-9 w-9 shrink-0 rounded-lg flex items-center justify-center text-white shadow-sm',
                            pendingTickets > 0 ? 'bg-red-600' : 'bg-red-500'
                        )}>
                            <LifeBuoy className="h-4 w-4" />
                        </div>
                        <div className="flex flex-col items-start flex-1 min-w-0">
                            <span className="text-sm font-bold leading-snug truncate w-full">
                                Soporte
                            </span>
                            <span className="text-[10px] font-semibold text-red-700 leading-snug truncate w-full">
                                {pendingTickets > 0
                                    ? `${pendingTickets} ticket${pendingTickets === 1 ? '' : 's'} pendiente${pendingTickets === 1 ? '' : 's'}`
                                    : 'Tickets y dudas'}
                            </span>
                        </div>
                    </div>
                    {pendingTickets > 0 && (
                        <span
                            title={`${pendingTickets} ticket${pendingTickets === 1 ? '' : 's'} pendiente${pendingTickets === 1 ? '' : 's'}`}
                            className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[10px] font-black shadow-sm shadow-red-600/30 shrink-0"
                        >
                            {pendingTickets > 99 ? '99+' : pendingTickets}
                        </span>
                    )}
                </Link>

                <Link
                    href="/admin/profile"
                    className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white border border-zinc-100 hover:bg-zinc-100 transition-colors group cursor-pointer"
                >
                    <div className="h-10 w-10 shrink-0 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold uppercase group-hover:scale-105 transition-transform">
                        {userInitial}
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-zinc-900 truncate">
                            {fullName || 'Admin'}
                        </p>
                        <p className="text-xs text-zinc-500 truncate">{email}</p>
                    </div>
                </Link>
                <LogoutButton className="w-full justify-start text-zinc-700 hover:bg-zinc-100 hover:text-red-600" />
            </div>
        </>
    )

    return (
        <>
            {/* Mobile Topbar */}
            <header className="lg:hidden h-14 bg-white border-b border-zinc-200 px-4 flex items-center justify-between shrink-0 z-40">
                <Link href="/admin" className="flex items-center gap-2.5">
                    <ShieldCheck className="h-5 w-5 text-indigo-600" />
                    <span className="text-lg font-black text-zinc-900 tracking-tighter">cPanel Admin</span>
                </Link>
                <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Abrir menú de administración"
                    onClick={() => setMobileOpen(true)}
                    className="h-9 w-9 text-zinc-600 hover:text-zinc-900"
                >
                    <Menu className="h-5 w-5" />
                </Button>
            </header>

            {/* Desktop Sidebar */}
            <aside className="hidden lg:flex w-64 bg-white border-r border-zinc-200 flex-col shrink-0 h-screen">
                {renderNavContent(false)}
            </aside>

            {/* Mobile Drawer */}
            <div
                className={cn(
                    'fixed inset-0 z-50 lg:hidden transition-opacity duration-200 bg-black/40 backdrop-blur-sm',
                    mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                )}
            >
                <div className="absolute inset-0" onClick={() => setMobileOpen(false)} />
                <aside
                    className={cn(
                        'absolute left-0 top-0 bottom-0 w-72 bg-white flex flex-col shadow-2xl h-[100dvh] transition-transform duration-200 ease-out',
                        mobileOpen ? 'translate-x-0' : '-translate-x-full'
                    )}
                >
                    {renderNavContent(true)}
                </aside>
            </div>
        </>
    )
}
