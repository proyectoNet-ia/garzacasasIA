'use client'

import { useState, useEffect } from 'react'
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Star, MessageSquare, ArrowUpRight, ShieldCheck, BadgeCheck } from "lucide-react"
import { IconWhatsApp } from "@/components/ui/SocialIcons"
import { ScrollReveal } from "@/components/ui/ScrollReveal"
import { createClient } from "@/lib/supabase-client"
import Link from 'next/link'
import { WhatsAppLeadModal, type WhatsAppLeadTarget } from "./WhatsAppLeadModal"
import { isPaidVerifiedAgent } from "@/lib/anti-abuse"
import { PUBLIC_AGENT_COLUMNS } from "@/lib/public-agents"
import { calculateAgentRating } from "@/lib/agent-rating"

interface Agent {
    id: string
    full_name: string | null
    role: string | null
    avatar_url: string | null
    bio: string | null
    phone: string | null
    whatsapp: string | null
    isVerified?: boolean
    stats?: {
        sales: string
        rating: string
        experience: string
    }
}

function AgentCardSkeleton() {
    return (
        <div className="h-full w-[265px] shrink-0 snap-center sm:w-auto bg-white rounded-[2rem] sm:rounded-[2.5rem] p-3 sm:p-3.5 border border-zinc-200">
            <Skeleton className="h-48 sm:h-auto sm:aspect-[4/5] w-full rounded-[1.5rem] sm:rounded-[2rem] mb-3 sm:mb-4" />
            <div className="px-2 pb-2 space-y-3">
                <div className="flex justify-between items-start gap-2">
                    <div className="space-y-1.5 flex-1">
                        <Skeleton className="h-5 w-3/4 rounded-lg" />
                        <Skeleton className="h-3 w-1/2 rounded-md" />
                    </div>
                    <Skeleton className="h-5 w-12 rounded-full shrink-0" />
                </div>
                <div className="grid grid-cols-2 gap-2 pt-3 border-t border-zinc-100">
                    <div className="space-y-1.5">
                        <Skeleton className="h-3 w-14 rounded-md" />
                        <Skeleton className="h-4 w-16 rounded-md" />
                    </div>
                    <div className="space-y-1.5">
                        <Skeleton className="h-3 w-12 rounded-md" />
                        <Skeleton className="h-4 w-14 rounded-md" />
                    </div>
                </div>
                <Skeleton className="h-11 w-full rounded-xl" />
            </div>
        </div>
    )
}

export function Agents() {
    const [agents, setAgents] = useState<Agent[]>([])
    const [loading, setLoading] = useState(true)
    const [supabase] = useState(() => createClient())
    const [leadTarget, setLeadTarget] = useState<WhatsAppLeadTarget | null>(null)

    useEffect(() => {
        async function fetchAgents() {
            try {
                // Vista pública segura de agentes y admins (excluye email, datos de pago y suspendidos)
                let { data, error } = await supabase
                    .from('public_agent_profiles')
                    .select(PUBLIC_AGENT_COLUMNS)
                    .in('role', ['agent', 'admin'])
                    .limit(16)

                if (error) {
                    const fallback = await supabase
                        .from('profiles')
                        .select('id, full_name, company_name, avatar_url, bio, phone, whatsapp, role, is_unlimited, subscription_plan, subscription_status, subscription_expires_at, created_at')
                        .in('role', ['agent', 'admin'])
                        .limit(16)
                    if (fallback.error) throw fallback.error
                    data = fallback.data as any
                }

                const rows = (data || []).filter((p: any) => p.status !== 'suspended')
                const agentIds = rows.map((p: any) => p.id).filter(Boolean)

                // Conteo en lote de propiedades activas para evaluar reputación real sin N+1
                const propertyCountByAgent: Record<string, number> = {}
                if (agentIds.length > 0) {
                    const { data: activeProps } = await supabase
                        .from('properties')
                        .select('agent_id')
                        .in('agent_id', agentIds)
                        .eq('status', 'active')

                    ;(activeProps || []).forEach((row: { agent_id: string }) => {
                        propertyCountByAgent[row.agent_id] = (propertyCountByAgent[row.agent_id] || 0) + 1
                    })
                }

                const allFormatted: Agent[] = rows.map((p: any) => {
                    const years = p.created_at
                        ? Math.max(1, new Date().getFullYear() - new Date(p.created_at).getFullYear() + 1)
                        : 1
                    const rating = calculateAgentRating(p, propertyCountByAgent[p.id] || 0)
                    return {
                        id: p.id,
                        full_name: p.full_name || 'Agente Garza Casas',
                        role: p.company_name || 'Consultor Inmobiliario',
                        avatar_url: p.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(p.full_name || 'A')}&background=1e3a5f&color=fff`,
                        bio: p.bio,
                        phone: p.phone || null,
                        whatsapp: p.whatsapp || p.phone || null,
                        isVerified: isPaidVerifiedAgent(p),
                        stats: {
                            sales: "10+",
                            rating: rating.formatted,
                            experience: `${years} ${years === 1 ? 'año' : 'años'}`
                        }
                    }
                })

                // Priorizar verificados/pagos y mayor calificación al inicio manteniendo visibles los demás activos
                const sortedAgents = [...allFormatted].sort((a, b) => {
                    const verDiff = Number(Boolean(b.isVerified)) - Number(Boolean(a.isVerified))
                    if (verDiff !== 0) return verDiff
                    return parseFloat(b.stats?.rating || '0') - parseFloat(a.stats?.rating || '0')
                })
                setAgents(sortedAgents.slice(0, 8))
            } catch (error) {
                console.error('Error fetching agents:', error)
            } finally {
                setLoading(false)
            }
        }

        fetchAgents()
    }, [supabase])

    return (
        <section id="agentes" className="py-16 sm:py-24 bg-zinc-50 relative overflow-hidden transition-colors duration-300">
            {/* Soft Ambient Background */}
            <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-black/5 to-transparent" />

            <div className="container mx-auto px-4 md:px-6 relative">
                <ScrollReveal className="text-center space-y-4 mb-10 sm:mb-16 max-w-3xl mx-auto">
                    <Badge variant="outline" className="border-blue-500/20 bg-blue-500/5 text-blue-600 rounded-full px-4 py-1 uppercase tracking-widest text-[10px] font-bold">
                        Nuestro Equipo
                    </Badge>
                    <h2 className="text-4xl font-black tracking-tighter text-zinc-700 sm:text-6xl font-heading leading-[0.9]">
                        Agentes que Transforman la <span className="text-blue-500 italic">Experiencia</span>
                    </h2>
                    <p className="text-zinc-500 text-base sm:text-lg font-medium leading-relaxed px-2 sm:px-0">
                        Expertos capacitados con herramientas de IA para ofrecerte el análisis de mercado más preciso en toda la República Mexicana.
                    </p>
                </ScrollReveal>

                {loading ? (
                    <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-4 -mx-4 px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-6 sm:overflow-visible">
                        {Array.from({ length: 4 }).map((_, idx) => (
                            <AgentCardSkeleton key={`agent-skeleton-${idx}`} />
                        ))}
                    </div>
                ) : (
                    <>
                    <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-4 -mx-4 px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-6 sm:overflow-visible">
                        {agents.map((agent, i) => (
                            <ScrollReveal
                                key={agent.id}
                                delay={i * 0.08}
                                className="h-full w-[265px] shrink-0 snap-center sm:w-auto"
                            >
                                <div className="group relative h-full bg-white rounded-[2rem] sm:rounded-[2.5rem] p-3 sm:p-3.5 border border-zinc-200 transition-all duration-500 hover:border-blue-500/30 hover:shadow-[0_30px_70px_-20px_rgba(0,0,0,0.08)] flex flex-col justify-between">
                                    <div>
                                        {/* Clickable image area → goes to agent profile */}
                                        <Link href={`/agentes/${agent.id}`} className="block">
                                            <div className={`relative h-48 sm:h-auto sm:aspect-[4/5] rounded-[1.5rem] sm:rounded-[2rem] overflow-hidden mb-3 sm:mb-4 bg-white ${agent.isVerified ? 'ring-2 ring-[#1883FF]/40' : ''}`}>
                                                <img
                                                    src={agent.avatar_url || ''}
                                                    alt={agent.full_name || ''}
                                                    loading="lazy"
                                                    decoding="async"
                                                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                                                />
                                                {agent.isVerified && (
                                                    <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-[#0b3a7b]/90 backdrop-blur-md px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-md">
                                                        <ShieldCheck className="h-3 w-3 text-[#75C3FF]" />
                                                        Verificado
                                                    </div>
                                                )}
                                                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-500" />
                                                {/* View Profile Overlay */}
                                                <div className="absolute inset-0 flex items-end justify-center pb-3 sm:pb-6 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-all duration-500">
                                                    <span className="bg-white/20 backdrop-blur-xl border border-white/30 text-white font-bold text-[11px] uppercase tracking-wider px-4 py-2 rounded-full flex items-center gap-1.5">
                                                        Ver perfil <ArrowUpRight className="h-3 w-3" />
                                                    </span>
                                                </div>
                                            </div>
                                        </Link>

                                        <div className="px-2 pb-2 space-y-3">
                                            <div className="flex justify-between items-start gap-2">
                                                <Link href={`/agentes/${agent.id}`} className="hover:text-blue-600 transition-colors flex-1 min-w-0">
                                                    <h3 className="text-base font-bold text-zinc-700 group-hover:text-blue-600 transition-colors truncate flex items-center gap-1">
                                                        <span className="truncate">{agent.full_name}</span>
                                                        {agent.isVerified && (
                                                            <BadgeCheck className="h-4 w-4 text-[#1883FF] fill-[#1883FF]/15 shrink-0" />
                                                        )}
                                                    </h3>
                                                    <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400 truncate">{agent.role}</p>
                                                </Link>
                                                <div className="flex items-center gap-1 bg-amber-500/10 text-amber-600 px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0">
                                                    <Star className="h-3 w-3 fill-amber-600" />
                                                    {agent.stats?.rating}
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-zinc-100">
                                                <div>
                                                    <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Experiencia</p>
                                                    <p className="text-sm font-bold text-zinc-700">{agent.stats?.experience}</p>
                                                </div>
                                                <div>
                                                    <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Rating</p>
                                                    <p className="text-sm font-bold text-zinc-700">{agent.stats?.rating} ★</p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="px-2 pt-2">
                                        {/* Contact or View Profile */}
                                        {agent.whatsapp ? (
                                            <button
                                                type="button"
                                                onClick={() => setLeadTarget({
                                                    agentId: agent.id,
                                                    agentName: agent.full_name || 'Asesor Garza Casas',
                                                    waNumber: agent.whatsapp!.replace(/\D/g, ''),
                                                    source: 'agent_card'
                                                })}
                                                className="flex w-full h-11 rounded-xl bg-green-600 hover:bg-green-700 transition-all text-white font-bold items-center justify-center gap-2 shadow-sm text-xs cursor-pointer"
                                            >
                                                <IconWhatsApp className="h-4 w-4" />
                                                Contactar por WhatsApp
                                            </button>
                                        ) : (
                                            <Link href={`/agentes/${agent.id}`}>
                                                <Button className="w-full h-11 rounded-xl bg-zinc-950 text-white hover:bg-blue-600 transition-all font-bold gap-2 text-xs">
                                                    <MessageSquare className="h-4 w-4" />
                                                    Ver perfil completo
                                                </Button>
                                            </Link>
                                        )}
                                    </div>
                                </div>
                            </ScrollReveal>
                        ))}
                    </div>
                    {agents.length > 1 && (
                        <p className="sm:hidden text-center text-[11px] font-bold uppercase tracking-widest text-zinc-400 mt-1">
                            Desliza para ver más agentes →
                        </p>
                    )}
                    </>
                )}
            </div>

            <WhatsAppLeadModal target={leadTarget} onClose={() => setLeadTarget(null)} />
        </section>
    )
}
