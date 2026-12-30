'use client'

import { useState, useEffect, useRef } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { IconWhatsApp } from '@/components/ui/SocialIcons'
import { trackPropertyInteraction } from '@/lib/analytics'
import { Loader2, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { handlePhoneChange } from '@/hooks/usePhoneFormat'

export interface WhatsAppLeadTarget {
    propertyId?: string | null
    agentId: string
    agentName?: string
    propertyTitle?: string
    propertyLocation?: string
    priceLabel?: string
    propertyUrl?: string
    waNumber: string
    source?: 'card' | 'detail' | 'mobile_bar' | 'agent_card' | 'agent_profile'
}

interface WhatsAppLeadModalProps {
    target: WhatsAppLeadTarget | null
    onClose: () => void
}

const LOWERCASE_NAME_PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e'])

/**
 * Formatea nombres propios en Title Case respetando preposiciones en español
 * y conservando el espacio final mientras el usuario escribe.
 */
function formatPersonName(raw: string, preserveTrailingSpace = false): string {
    const cleaned = raw.replace(/\s{2,}/g, ' ')
    const hasTrailingSpace = preserveTrailingSpace && /\s$/.test(cleaned)
    const trimmed = cleaned.trim()
    if (!trimmed) return ''

    const formatted = trimmed
        .split(' ')
        .map((word, index) => {
            const lower = word.toLocaleLowerCase('es-MX')
            if (index > 0 && LOWERCASE_NAME_PARTICLES.has(lower)) {
                return lower
            }
            return lower.charAt(0).toLocaleUpperCase('es-MX') + lower.slice(1)
        })
        .join(' ')

    return hasTrailingSpace ? `${formatted} ` : formatted
}

export function WhatsAppLeadModal({ target, onClose }: WhatsAppLeadModalProps) {
    const [clientName, setClientName] = useState('')
    const [countryCode, setCountryCode] = useState<'+52' | '+1'>('+52')
    const [clientPhone, setClientPhone] = useState('')
    const [honeypot, setHoneypot] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const openedAtRef = useRef<number>(Date.now())

    useEffect(() => {
        if (target) {
            openedAtRef.current = Date.now()
            setHoneypot('')
        }
    }, [target])

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!target) return

        const trimmedName = formatPersonName(clientName)
        const digits = clientPhone.replace(/\D/g, '')

        if (!trimmedName) {
            toast.error('Ingresa tu nombre para continuar')
            return
        }
        if (digits.length < 10) {
            toast.error('Ingresa un número de teléfono válido (10 dígitos)')
            return
        }

        setSubmitting(true)
        try {
            const res = await fetch('/api/leads', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    propertyId: target.propertyId || null,
                    agentId: target.agentId,
                    clientName: trimmedName,
                    clientPhone: `${countryCode} ${clientPhone.trim()}`,
                    message: target.propertyTitle
                        ? `Interés por WhatsApp (${target.source || 'web'}): ${target.propertyTitle}`
                        : `Asesoría directa por WhatsApp (${target.source || 'agent'})`,
                    website: honeypot,
                    openedAt: openedAtRef.current,
                }),
            })

            if (!res.ok) {
                const err = await res.json().catch(() => ({}))
                throw new Error(err.error || 'No se pudo registrar tu solicitud')
            }

            // Registrar también la interacción de analítica si aplica a una propiedad
            if (target.propertyId) {
                trackPropertyInteraction(target.propertyId, target.agentId, 'whatsapp_click', {
                    source: target.source || 'web',
                })
            }

            const rawMessage = target.propertyTitle
                ? `Hola, soy *${trimmedName}* y me interesa esta propiedad en Garza Casas:\n\n▸ *Propiedad:* ${target.propertyTitle.trim()}\n▸ *Ubicación:* ${(target.propertyLocation || '').trim()}\n▸ *Precio:* ${target.priceLabel || 'Consultar'}\n▸ *Ficha:* ${target.propertyUrl || ''}`
                : `Hola *${target.agentName || 'Asesor'}*, soy *${trimmedName}* y me gustaría recibir asesoría inmobiliaria en Garza Casas.`
            const waMessage = encodeURIComponent(rawMessage)
            const waUrl = `https://wa.me/${target.waNumber}?text=${waMessage}`

            window.open(waUrl, '_blank', 'noopener,noreferrer')
            setClientName('')
            setClientPhone('')
            onClose()
        } catch (error: any) {
            toast.error(error?.message || 'Ocurrió un error al continuar a WhatsApp')
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md rounded-[2rem] border-zinc-200 bg-white p-6 sm:p-8">
                <DialogHeader className="space-y-2 text-left">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-green-50 text-green-600 mb-1">
                        <IconWhatsApp className="h-6 w-6" />
                    </div>
                    <DialogTitle className="text-xl font-black text-zinc-700 tracking-tight">
                        Contactar por WhatsApp
                    </DialogTitle>
                    <DialogDescription className="text-sm text-zinc-500">
                        {target?.propertyTitle ? (
                            <>Déjanos tus datos para enviarte la ficha de <span className="font-semibold text-zinc-700">{target.propertyTitle}</span> y conectar directo con el asesor.</>
                        ) : (
                            <>Déjanos tus datos para conectar directo por WhatsApp con <span className="font-semibold text-zinc-700">{target?.agentName || 'el asesor'}</span>.</>
                        )}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4 mt-2">
                    {/* Campo honeypot anti-spam oculto para usuarios */}
                    <input
                        type="text"
                        name="website"
                        value={honeypot}
                        onChange={(e) => setHoneypot(e.target.value)}
                        tabIndex={-1}
                        autoComplete="off"
                        aria-hidden="true"
                        className="sr-only"
                    />
                    <div className="space-y-1.5">
                        <Label htmlFor="lead-name" className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                            Tu nombre
                        </Label>
                        <Input
                            id="lead-name"
                            type="text"
                            autoCapitalize="words"
                            required
                            value={clientName}
                            onChange={(e) => setClientName(formatPersonName(e.target.value, true))}
                            placeholder="Ej. Laura Martínez"
                            className="h-11 rounded-xl border-zinc-200 bg-zinc-50 text-zinc-700"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="lead-phone" className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                            Tu WhatsApp / Teléfono
                        </Label>
                        <div className="flex items-center gap-2">
                            <Select value={countryCode} onValueChange={(v) => setCountryCode(v as '+52' | '+1')}>
                                <SelectTrigger className="w-[105px] shrink-0 !h-11 rounded-xl border-zinc-200 bg-zinc-50 text-zinc-700 font-bold">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-white border-zinc-200 text-zinc-700 rounded-xl">
                                    <SelectItem value="+52" className="font-bold">🇲🇽 +52</SelectItem>
                                    <SelectItem value="+1" className="font-bold">🇺🇸 +1</SelectItem>
                                </SelectContent>
                            </Select>
                            <Input
                                id="lead-phone"
                                type="tel"
                                required
                                maxLength={14}
                                value={clientPhone}
                                onChange={(e) => handlePhoneChange(e, setClientPhone)}
                                placeholder="Ej. (352) 110-9364"
                                className="h-11 flex-1 rounded-xl border-zinc-200 bg-zinc-50 text-zinc-700"
                            />
                        </div>
                    </div>

                    <Button
                        type="submit"
                        disabled={submitting}
                        className="w-full h-12 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold gap-2 shadow-lg shadow-green-600/20"
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Conectando...
                            </>
                        ) : (
                            <>
                                <IconWhatsApp className="h-5 w-5" />
                                Continuar a WhatsApp
                            </>
                        )}
                    </Button>

                    <p className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-400 pt-1">
                        <ShieldCheck className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                        Tus datos solo se comparten con el asesor de esta propiedad.
                    </p>
                </form>
            </DialogContent>
        </Dialog>
    )
}
