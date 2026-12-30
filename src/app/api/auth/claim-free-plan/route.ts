import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase-server'
import { isValidUuid } from '@/lib/admin/agent-lifecycle'
import { recordFreePlanClaim } from '@/lib/anti-abuse-server'

export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}))
        const userId = typeof body?.userId === 'string' ? body.userId.trim() : ''

        if (!isValidUuid(userId)) {
            return NextResponse.json({ error: 'Identificador inválido.' }, { status: 400 })
        }

        const serviceSupabase = createServiceClient()
        const { data: authData, error: authError } = await serviceSupabase.auth.admin.getUserById(userId)

        if (authError || !authData?.user) {
            return NextResponse.json({ error: 'Usuario no encontrado.' }, { status: 404 })
        }

        const user = authData.user
        const metaPhone = typeof user.user_metadata?.phone === 'string' ? user.user_metadata.phone : null

        await recordFreePlanClaim({
            email: user.email || null,
            phone: metaPhone,
            whatsapp: metaPhone,
            userId: user.id,
        })

        return NextResponse.json({ success: true })
    } catch (error: any) {
        console.error('[ClaimFreePlan] Error:', error)
        return NextResponse.json({ error: 'No se pudo registrar la huella del plan.' }, { status: 500 })
    }
}
