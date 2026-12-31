'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
    Settings, Users, Building, Building2, FileText, BarChart3,
    User, ArrowLeftRight, ShieldCheck, LifeBuoy, DollarSign,
    Sparkles, Menu, X
} from 'lucide-react'
import { LogoutButton } from '@/components/auth/LogoutButton'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface AdminSidebarProps {
    fullName: string | null
    email: string | undefined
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
    { icon: ShieldCheck, label: 'Resumen', href: '/admin', badge: null },
    { icon: DollarSign, label: 'Ventas', href: '/admin/sales', badge: null },
    { icon: Sparkles, label: 'Paquetes', href: '/admin/packages', badge: null },
    { icon: Building2, label: 'Propiedades', href: '/admin/my-properties', badge: 'Ilimitadas' },
    { icon: User, label: 'Mi Perfil', href: '/admin/profile', badge: null },
    { icon: Users, label: 'Agentes', href: '/admin/agents', badge: null },
    { icon: Building, label: 'Global', href: '/admin/all-properties', badge: null },
    { icon: LifeBuoy, label: 'Soporte', href: '/admin/support', badge: null },
    { icon: FileText, label: 'CMS', href: '/admin/cms', badge: null },
    { icon: BarChart3, label: 'Analytics', href: '/admin/analytics', badge: null },
    { icon: Settings, label: 'Configuración', href: '/admin/settings', badge: null },
]

export function AdminSidebar({ fullName, email }: AdminSidebarProps) {
    const pathname = usePathname()
    const [mobileOpen, setMobileOpen] = useState(false)

    useEffect(() => {
        setMobileOpen(false)
    }, [pathname])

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
                                'flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors group',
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
                                <div className="flex flex-col items-start leading-tight flex-1 min-w-0">
                                    <span className="truncate w-full">{item.label}</span>
                                    {item.description && (
                                        <span className={cn(
                                            'text-[9px] font-medium opacity-60 leading-none mt-0.5 truncate w-full',
                                            item.isSpecial ? 'text-indigo-600' : 'text-zinc-500'
                                        )}>
                                            {item.description}
                                        </span>
                                    )}
                                </div>
                            </div>
                            {item.badge && (
                                <span className={cn(
                                    'text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0',
                                    item.isSpecial ? 'bg-indigo-600 text-white' : 'bg-blue-100 text-blue-700'
                                )}>
                                    {item.badge}
                                </span>
                            )}
                        </Link>
                    )
                })}
            </nav>

            {/* User Info & Logout */}
            <div className="p-4 border-t border-zinc-200 space-y-2 shrink-0">
                <Link
                    href="/admin/profile"
                    className="flex items-center gap-3 px-4 py-3 rounded-xl bg-zinc-50 hover:bg-zinc-100 transition-colors group cursor-pointer"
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
