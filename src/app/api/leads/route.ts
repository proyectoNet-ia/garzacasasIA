import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'

export async function POST(req: Request) {
    try {
        const body = await req.json()
        const propertyId = typeof body?.propertyId === 'string' ? body.propertyId.trim() : ''
        const agentId = typeof body?.agentId === 'string' ? body.agentId.trim() : ''
        const clientName = typeof body?.clientName === 'string' ? body.clientName.trim() : ''
        const clientPhone = typeof body?.clientPhone === 'string' ? body.clientPhone.trim() : ''
        const message = typeof body?.message === 'string' ? body.message.trim() : null

        if (!propertyId || !agentId || !clientName || !clientPhone) {
            return NextResponse.json(
                { error: 'Nombre, teléfono y propiedad son obligatorios.' },
                { status: 400 }
            )
        }

        const phoneDigits = clientPhone.replace(/\D/g, '')
        if (phoneDigits.length < 10) {
            return NextResponse.json(
                { error: 'Ingresa un número de teléfono válido (mínimo 10 dígitos).' },
                { status: 400 }
            )
        }

        const supabase = await createClient()

        const { data, error } = await supabase
            .from('leads')
            .insert({
                property_id: propertyId,
                agent_id: agentId,
                client_name: clientName,
                client_phone: clientPhone,
                message: message || 'Contacto vía WhatsApp',
            })
            .select('id, created_at')
            .single()

        if (error) {
            console.error('Error inserting lead:', error)
            return NextResponse.json(
                { error: 'No se pudo registrar el contacto.' },
                { status: 500 }
            )
        }

        return NextResponse.json({ success: true, lead: data })
    } catch (error: any) {
        return NextResponse.json(
            { error: error?.message || 'Error interno al registrar el lead.' },
            { status: 500 }
        )
    }
}
