import React from 'react'
import { Search, ShieldCheck, Zap, Lock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { ScrollReveal } from '@/components/ui/ScrollReveal'

export function BentoFeatures() {
    return (
        <section className="py-24 bg-white relative overflow-hidden">
            {/* Seamless transition from Hero - Light Mode Gradient */}
            <div className="absolute top-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-zinc-200 to-transparent" />

            <div className="container mx-auto px-4 md:px-6 relative z-10">
                <ScrollReveal className="flex flex-col items-center justify-center space-y-4 text-center mb-16">
                    <Badge variant="outline" className="border-blue-500/20 bg-blue-50 text-blue-600 rounded-full px-4 py-1 uppercase tracking-widest text-[10px] font-bold">
                        Plataforma Segura
                    </Badge>
                    <h2 className="text-3xl font-black tracking-tighter text-zinc-700 sm:text-5xl font-heading leading-[0.95]">
                        Tecnología que te protege <span className="text-blue-500 italic">en cada paso</span>
                    </h2>
                    <p className="max-w-[700px] text-zinc-500 md:text-xl font-medium">
                        Tu información está resguardada y tu experiencia de búsqueda es simple, rápida y 100% confiable.
                    </p>
                </ScrollReveal>

                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6 auto-rows-auto md:auto-rows-[250px]">
                    {/* Big Bento Box 1 - Privacidad y Protección de Datos */}
                    <ScrollReveal
                        className="md:col-span-2 md:row-span-2 group relative overflow-hidden rounded-[3rem] border border-zinc-100 bg-zinc-50 p-10 transition-all hover:border-blue-200 hover:shadow-2xl hover:shadow-blue-500/5"
                        delay={0.1}
                    >
                        <div className="relative z-10 flex h-full flex-col justify-between">
                            <div className="flex items-center justify-center h-16 w-16 rounded-3xl bg-blue-600 shadow-xl shadow-blue-600/20">
                                <Lock className="h-8 w-8 text-white" />
                            </div>
                            <div className="space-y-4">
                                <h3 className="text-3xl font-black text-zinc-700">Tus Datos Bien Resguardados</h3>
                                <p className="text-zinc-500 text-lg leading-relaxed max-w-sm">
                                    Seguridad y privacidad garantizada. Tu información personal y de contacto está protegida bajo estrictos estándares de cifrado y nunca es compartida sin tu autorización.
                                </p>
                            </div>
                        </div>
                        <div className="absolute top-10 right-10 opacity-5 group-hover:opacity-10 transition-opacity">
                            <ShieldCheck className="h-32 w-32 text-blue-600" />
                        </div>
                    </ScrollReveal>

                    {/* Small Bento Box 1 - Velocidad */}
                    <ScrollReveal
                        className="group relative overflow-hidden rounded-[2.5rem] border border-zinc-100 bg-white p-8 transition-all hover:border-zinc-200 hover:shadow-lg"
                        delay={0.2}
                    >
                        <div className="flex flex-col h-full items-center justify-center text-center gap-3">
                            <div className="h-12 w-12 rounded-2xl bg-blue-50 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Zap className="h-6 w-6 text-blue-600" />
                            </div>
                            <h4 className="text-lg font-bold text-zinc-700 uppercase tracking-tight">Alta Velocidad</h4>
                            <p className="text-xs text-zinc-500 font-medium">Carga inmediata y navegación fluida desde cualquier celular o computadora.</p>
                        </div>
                    </ScrollReveal>

                    {/* Small Bento Box 2 - Seguridad */}
                    <ScrollReveal
                        className="group relative overflow-hidden rounded-[2.5rem] border border-zinc-100 bg-white p-8 transition-all hover:border-zinc-200 hover:shadow-lg"
                        delay={0.3}
                    >
                        <div className="flex flex-col h-full items-center justify-center text-center gap-3">
                            <div className="h-12 w-12 rounded-2xl bg-green-50 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <ShieldCheck className="h-6 w-6 text-green-600" />
                            </div>
                            <h4 className="text-lg font-bold text-zinc-700 uppercase tracking-tight">Trato Seguro</h4>
                            <p className="text-xs text-zinc-500 font-medium">Perfiles de agentes verificados con contacto directo y transparente.</p>
                        </div>
                    </ScrollReveal>

                    {/* Medium Bento Box 1 - Búsqueda Fácil */}
                    <ScrollReveal
                        className="md:col-span-2 group relative overflow-hidden rounded-[2.5rem] border border-zinc-100 bg-zinc-900 p-8 transition-all hover:border-zinc-800 shadow-2xl"
                        delay={0.4}
                    >
                        <div className="flex items-center gap-8 h-full">
                            <div className="flex-1 space-y-2">
                                <h3 className="text-2xl font-black text-white">Búsqueda Sencilla</h3>
                                <p className="text-zinc-400 font-medium">Encuentra tu propiedad por zona, precio y servicios cercanos en segundos.</p>
                            </div>
                            <div className="h-20 w-32 bg-white/10 rounded-2xl border border-white/5 flex items-center justify-center shrink-0">
                                <Search className="h-10 w-10 text-white" />
                            </div>
                        </div>
                    </ScrollReveal>
                </div>
            </div>
        </section>
    )
}
