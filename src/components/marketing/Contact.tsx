'use client'

import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Phone, Mail, MapPin, Send } from "lucide-react"
import { ScrollReveal } from "@/components/ui/ScrollReveal"
import { toast } from "sonner"
import { formatPhoneDisplay } from "@/hooks/usePhoneFormat"

export interface ContactConfigProps {
    phone?: string
    email?: string
    whatsapp?: string
    address?: string
}

export function Contact({ contactConfig }: { contactConfig?: ContactConfigProps | null }) {
    const displayPhone = formatPhoneDisplay(contactConfig?.phone) || "(81) 1234-5678"
    const displayEmail = contactConfig?.email || "contacto@garzacasas.com"
    const displayAddress = contactConfig?.address || "Ciudad de México / Cobertura Nacional"
    const rawWhatsapp = contactConfig?.whatsapp || contactConfig?.phone || ""
    const whatsappHref = rawWhatsapp.startsWith("http")
        ? rawWhatsapp
        : rawWhatsapp.replace(/\D/g, "")
            ? `https://wa.me/${rawWhatsapp.replace(/\D/g, "")}`
            : null

    return (
        <section id="contacto" className="py-16 sm:py-24 bg-zinc-950 relative overflow-hidden">
            {/* Dark Aesthetic Decor */}
            <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-600/10 blur-[150px] rounded-full translate-x-1/2 -translate-y-1/2" />
            <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-white/5 blur-[100px] rounded-full -translate-x-1/2 translate-y-1/2" />

            <div className="container mx-auto px-4 md:px-6 relative">
                <div className="max-w-6xl mx-auto rounded-[2rem] sm:rounded-[3rem] lg:rounded-[4rem] bg-white/[0.02] border border-white/5 backdrop-blur-3xl overflow-hidden shadow-2xl">
                    <div className="grid grid-cols-1 lg:grid-cols-2">
                        {/* Info Side */}
                        <ScrollReveal direction="right" className="min-w-0 p-6 sm:p-10 lg:p-20 space-y-8 sm:space-y-12 bg-white/[0.02] border-b lg:border-b-0 lg:border-r border-white/5">
                            <div className="space-y-6">
                                <Badge variant="outline" className="border-blue-500/30 bg-blue-500/10 text-blue-400 rounded-full px-4 py-1 uppercase tracking-widest text-[10px] font-bold">
                                    Hablemos Hoy
                                </Badge>
                                <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tighter text-white font-heading leading-[0.95]">
                                    ¿Listo para tu próxima <span className="text-blue-500 italic block">Inversión?</span>
                                </h2>
                                <p className="text-zinc-300 text-base sm:text-lg font-medium leading-relaxed">
                                    Estamos aquí para resolver tus dudas y guiarte en cada paso del proceso inmobiliario en toda la República Mexicana.
                                </p>
                            </div>

                            <div className="space-y-5 sm:space-y-8">
                                <a href={`tel:${displayPhone.replace(/\s+/g, '')}`} className="flex items-center gap-3.5 sm:gap-6 group min-w-0">
                                    <div className="h-11 w-11 sm:h-14 sm:w-14 shrink-0 rounded-xl sm:rounded-2xl bg-white/5 flex items-center justify-center text-blue-500 group-hover:bg-blue-600 group-hover:text-white transition-all duration-500 ring-1 ring-white/10">
                                        <Phone className="h-5 w-5 sm:h-6 sm:w-6" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Llámanos</p>
                                        <p className="text-base sm:text-lg lg:text-xl font-bold text-white group-hover:text-blue-400 transition-colors break-words">{displayPhone}</p>
                                    </div>
                                </a>
                                <a href={`mailto:${displayEmail}`} className="flex items-center gap-3.5 sm:gap-6 group min-w-0">
                                    <div className="h-11 w-11 sm:h-14 sm:w-14 shrink-0 rounded-xl sm:rounded-2xl bg-white/5 flex items-center justify-center text-blue-500 group-hover:bg-blue-600 group-hover:text-white transition-all duration-500 ring-1 ring-white/10">
                                        <Mail className="h-5 w-5 sm:h-6 sm:w-6" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Email</p>
                                        <p className="text-sm sm:text-lg lg:text-xl font-bold text-white group-hover:text-blue-400 transition-colors break-all sm:break-normal">{displayEmail}</p>
                                    </div>
                                </a>
                                <div className="flex items-center gap-3.5 sm:gap-6 group min-w-0">
                                    <div className="h-11 w-11 sm:h-14 sm:w-14 shrink-0 rounded-xl sm:rounded-2xl bg-white/5 flex items-center justify-center text-blue-500 group-hover:bg-blue-600 group-hover:text-white transition-all duration-500 ring-1 ring-white/10">
                                        <MapPin className="h-5 w-5 sm:h-6 sm:w-6" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Oficina</p>
                                        <p className="text-base sm:text-lg lg:text-xl font-bold text-white break-words">{displayAddress}</p>
                                    </div>
                                </div>
                            </div>
                        </ScrollReveal>

                        {/* Form Side */}
                        <ScrollReveal direction="left" className="min-w-0 p-6 sm:p-10 lg:p-20 bg-black/40">
                            <ContactForm whatsappHref={whatsappHref} />
                        </ScrollReveal>
                    </div>
                </div>
            </div>
        </section>
    )
}

function ContactForm({ whatsappHref }: { whatsappHref: string | null }) {
    const [loading, setLoading] = useState(false)
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        message: ''
    })

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)

        try {
            const response = await fetch('/api/contact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            })

            const data = await response.json()

            if (response.ok) {
                toast.success('¡Mensaje enviado con éxito!', {
                    description: 'Te contactaremos a la brevedad.'
                })
                setFormData({ name: '', email: '', message: '' })
            } else {
                throw new Error(data.error || 'Algo salió mal')
            }
        } catch (error: any) {
            toast.error('Error al enviar mensaje', {
                description: error.message
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <form className="space-y-6" onSubmit={handleSubmit}>
            <div className="grid sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-zinc-400 ml-1">Nombre</label>
                    <input
                        type="text"
                        required
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="Tu nombre"
                        className="w-full h-12 sm:h-14 bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 text-sm sm:text-base outline-none focus:border-blue-500/50 transition-all text-white font-medium placeholder:text-zinc-500"
                    />
                </div>
                <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-zinc-400 ml-1">Email</label>
                    <input
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="tu@email.com"
                        className="w-full h-12 sm:h-14 bg-white/5 border border-white/10 rounded-2xl px-4 sm:px-6 text-sm sm:text-base outline-none focus:border-blue-500/50 transition-all text-white font-medium placeholder:text-zinc-500"
                    />
                </div>
            </div>
            <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-400 ml-1">Mensaje</label>
                <textarea
                    rows={4}
                    required
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    placeholder="¿En qué podemos ayudarte?"
                    className="w-full bg-white/5 border border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-sm sm:text-base outline-none focus:border-blue-500/50 transition-all text-white font-medium placeholder:text-zinc-500 resize-none"
                ></textarea>
            </div>
            <Button
                type="submit"
                disabled={loading}
                className="w-full h-14 sm:h-16 rounded-2xl bg-blue-500 text-white hover:bg-blue-400 transition-all font-black uppercase tracking-widest text-xs sm:text-sm shadow-xl shadow-blue-500/25 gap-3 group"
            >
                {loading ? 'Enviando...' : 'Enviar Mensaje'}
                {!loading && <Send className="h-5 w-5 transition-transform group-hover:translate-x-1 group-hover:-translate-y-1" />}
            </Button>
            {whatsappHref && (
                <p className="text-center text-[10px] font-bold text-zinc-500 uppercase tracking-wider sm:tracking-widest leading-relaxed pt-4">
                    O escríbenos por{' '}
                    <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-green-500 hover:underline"
                    >
                        WhatsApp
                    </a>{' '}
                    para respuesta inmediata
                </p>
            )}
        </form>
    )
}
