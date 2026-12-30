import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'

const RATE_WINDOW_MS = 10 * 60 * 1000 // 10 minutos
const MAX_REQUESTS_PER_IP = 5
const DEDUP_WINDOW_MS = 5 * 60 * 1000 // 5 minutos

const ipHits = new Map<string, number[]>()
const recentLeadKeys = new Map<string, number>()

function getClientIp(req: Request): string {
    const forwarded = req.headers.get('x-forwarded-for')
    if (forwarded) return forwarded.split(',')[0].trim()
    return req.headers.get('x-real-ip') || 'unknown'
}

function isRateLimited(ip: string, now: number): boolean {
    const timestamps = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS)
    if (timestamps.length >= MAX_REQUESTS_PER_IP) {
        ipHits.set(ip, timestamps)
        return true
    }
    timestamps.push(now)
    ipHits.set(ip, timestamps)
    return false
}

export async function POST(req: Request) {
    try {
        const body = await req.json()
        const now = Date.now()

        // 1. Honeypot: si un bot llena el campo oculto, responder OK sin guardar
        if (typeof body?.website === 'string' && body.website.trim().length > 0) {
            return NextResponse.json({ success: true })
        }

        // 2. Tiempo mínimo de llenado (1.2s desde apertura del modal)
        if (typeof body?.openedAt === 'number' && now - body.openedAt < 1200) {
            return NextResponse.json(
                { error: 'Por favor espera un momento antes de enviar.' },
                { status: 429 }
            )
        }

        // 3. Rate limit por IP
        const ip = getClientIp(req)
        if (isRateLimited(ip, now)) {
            return NextResponse.json(
                { error: 'Demasiados intentos recientes. Intenta de nuevo en unos minutos.' },
                { status: 429 }
            )
        }

        const propertyId = typeof body?.propertyId === 'string' && body.propertyId.trim() ? body.propertyId.trim() : null
        const agentId = typeof body?.agentId === 'string' ? body.agentId.trim() : ''
        const clientName = typeof body?.clientName === 'string' ? body.clientName.trim().slice(0, 80) : ''
        const clientPhone = typeof body?.clientPhone === 'string' ? body.clientPhone.trim().slice(0, 25) : ''
        const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 300) : null

        if (!agentId || clientName.length < 2 || !clientPhone) {
            return NextResponse.json(
                { error: 'Nombre, teléfono y asesor son obligatorios.' },
                { status: 400 }
            )
        }

        const phoneDigits = clientPhone.replace(/\D/g, '')
        if (phoneDigits.length < 10 || phoneDigits.length > 15) {
            return NextResponse.json(
                { error: 'Ingresa un número de teléfono válido (10 a 15 dígitos).' },
                { status: 400 }
            )
        }

        // 4. Deduplicación rápida (mismo teléfono + mismo asesor en < 5 min)
        const dedupKey = `${agentId}:${phoneDigits}`
        const lastSent = recentLeadKeys.get(dedupKey)
        if (lastSent && now - lastSent < DEDUP_WINDOW_MS) {
            return NextResponse.json({ success: true, deduplicated: true })
        }

        const supabase = await createClient()

        const { error } = await supabase
            .from('leads')
            .insert({
                property_id: propertyId,
                agent_id: agentId,
                client_name: clientName,
                client_phone: clientPhone,
                message: message || 'Contacto vía WhatsApp',
            })

        if (error) {
            console.error('Error inserting lead:', error)
            return NextResponse.json(
                { error: 'No se pudo registrar el contacto.' },
                { status: 500 }
            )
        }

        recentLeadKeys.set(dedupKey, now)
        return NextResponse.json({ success: true })
    } catch (error: any) {
        return NextResponse.json(
            { error: error?.message || 'Error interno al registrar el lead.' },
            { status: 500 }
        )
    }
}
