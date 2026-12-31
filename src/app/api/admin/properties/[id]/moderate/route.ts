import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase-server'

export async function POST(
    req: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    try {
        const { id: propertyId } = await context.params
        if (!propertyId) {
            return NextResponse.json({ error: 'ID de propiedad requerido.' }, { status: 400 })
        }

        const userClient = await createClient()
        const {
            data: { user },
            error: authError,
        } = await userClient.auth.getUser()

        if (authError || !user) {
            return NextResponse.json({ error: 'No autenticado.' }, { status: 401 })
        }

        const { data: adminProfile } = await userClient
            .from('profiles')
            .select('role, status, full_name')
            .eq('id', user.id)
            .maybeSingle()

        if (adminProfile?.role !== 'admin' || adminProfile?.status === 'suspended') {
            return NextResponse.json({ error: 'Permisos insuficientes de administrador.' }, { status: 403 })
        }

        const body = await req.json().catch(() => ({}))
        const action = body?.action === 'approve' ? 'approve' : body?.action === 'block' ? 'block' : null
        const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 1000) : ''

        if (!action) {
            return NextResponse.json({ error: 'Acción inválida (usa block o approve).' }, { status: 400 })
        }

        if (action === 'block' && reason.length < 5) {
            return NextResponse.json(
                { error: 'Especifica el motivo del bloqueo (mínimo 5 caracteres).' },
                { status: 400 }
            )
        }

        const serviceSupabase = createServiceClient()

        const { data: property, error: propError } = await serviceSupabase
            .from('properties')
            .select('id, title, agent_id, status, moderation_status, moderation_ticket_id')
            .eq('id', propertyId)
            .maybeSingle()

        if (propError || !property) {
            return NextResponse.json({ error: 'Propiedad no encontrada.' }, { status: 404 })
        }

        if (action === 'block') {
            let ticketId = property.moderation_ticket_id as string | null

            // Crear ticket de soporte para el agente si no existe uno abierto por moderación
            if (!ticketId && property.agent_id) {
                const { data: ticket, error: ticketError } = await serviceSupabase
                    .from('support_tickets')
                    .insert({
                        agent_id: property.agent_id,
                        subject: `Propiedad inhabilitada: ${property.title || 'Sin título'}`,
                        description: reason,
                        priority: 'priority',
                        status: 'in_progress',
                        category: 'other',
                    })
                    .select('id')
                    .single()

                if (ticketError) {
                    console.error('[Moderate] Error creando ticket:', ticketError)
                    return NextResponse.json(
                        { error: 'No se pudo generar el ticket de soporte para el agente.' },
                        { status: 500 }
                    )
                }
                ticketId = ticket.id
            }

            if (ticketId) {
                await serviceSupabase
                    .from('ticket_messages')
                    .insert({
                        ticket_id: ticketId,
                        sender_id: user.id,
                        content: `Tu propiedad "${property.title || 'Sin título'}" fue inhabilitada temporalmente por administración.\n\nMotivo: ${reason}\n\nPuedes editar la información desde "Mis Propiedades" y responder en este ticket cuando esté lista para revisión.`,
                        is_admin_reply: true,
                    })

                await serviceSupabase
                    .from('support_tickets')
                    .update({
                        status: 'in_progress',
                        last_message_at: new Date().toISOString(),
                    })
                    .eq('id', ticketId)
            }

            const { error: updatePropError } = await serviceSupabase
                .from('properties')
                .update({
                    status: 'draft',
                    moderation_status: 'blocked',
                    moderation_reason: reason,
                    moderation_ticket_id: ticketId,
                    moderated_at: new Date().toISOString(),
                    moderated_by: user.id,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', property.id)

            if (updatePropError) {
                console.error('[Moderate] Error bloqueando propiedad:', updatePropError)
                return NextResponse.json({ error: 'No se pudo inhabilitar la propiedad.' }, { status: 500 })
            }

            if (property.agent_id) {
                await serviceSupabase
                    .from('notifications')
                    .insert({
                        user_id: property.agent_id,
                        title: 'Propiedad inhabilitada por moderación',
                        message: `"${property.title || 'Tu propiedad'}" fue ocultada temporalmente. Motivo: ${reason}`,
                        type: 'warning',
                        link: '/dashboard/support',
                    })
            }

            return NextResponse.json({
                success: true,
                moderation_status: 'blocked',
                status: 'draft',
                moderation_ticket_id: ticketId,
            })
        }

        // action === 'approve'
        const { error: approveError } = await serviceSupabase
            .from('properties')
            .update({
                status: 'active',
                moderation_status: 'approved',
                moderation_reason: null,
                moderated_at: new Date().toISOString(),
                moderated_by: user.id,
                updated_at: new Date().toISOString(),
            })
            .eq('id', property.id)

        if (approveError) {
            console.error('[Moderate] Error aprobando propiedad:', approveError)
            return NextResponse.json({ error: 'No se pudo rehabilitar la propiedad.' }, { status: 500 })
        }

        if (property.moderation_ticket_id) {
            await serviceSupabase
                .from('ticket_messages')
                .insert({
                    ticket_id: property.moderation_ticket_id,
                    sender_id: user.id,
                    content: `Hemos corroborado los cambios en "${property.title || 'tu propiedad'}". La publicación fue rehabilitada y ya es visible en el catálogo público.`,
                    is_admin_reply: true,
                })

            await serviceSupabase
                .from('support_tickets')
                .update({
                    status: 'resolved',
                    last_message_at: new Date().toISOString(),
                })
                .eq('id', property.moderation_ticket_id)
        }

        if (property.agent_id) {
            await serviceSupabase
                .from('notifications')
                .insert({
                    user_id: property.agent_id,
                    title: 'Propiedad rehabilitada',
                    message: `"${property.title || 'Tu propiedad'}" fue aprobada y ya está activa en el catálogo.`,
                    type: 'success',
                    link: '/dashboard/listings',
                })
        }

        return NextResponse.json({
            success: true,
            moderation_status: 'approved',
            status: 'active',
        })
    } catch (error: any) {
        console.error('[Moderate API Error]:', error)
        return NextResponse.json({ error: error?.message || 'Error interno.' }, { status: 500 })
    }
}
