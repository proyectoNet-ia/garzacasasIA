import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase-server'
import {
    getPayPalOrderDetails,
    isValidPayPalId,
    verifyPayPalWebhookSignature,
} from '@/lib/paypal/client'

/**
 * Receptor blindado de Webhooks de PayPal
 * 1. Verifica firma criptográfica si PAYPAL_WEBHOOK_ID está configurado
 * 2. Valida servidor-a-servidor contra la API v2 de PayPal antes de aprobar suscripciones
 */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json()
        const eventType = typeof body?.event_type === 'string' ? body.event_type : ''
        const resource = body?.resource

        // 1. Verificación criptográfica de firma de PayPal (cuando PAYPAL_WEBHOOK_ID está definido)
        const webhookId = process.env.PAYPAL_WEBHOOK_ID?.trim()
        if (webhookId) {
            const isValidSig = await verifyPayPalWebhookSignature(req.headers, body, webhookId)
            if (!isValidSig) {
                console.warn('[PayPal Webhook] Firma criptográfica inválida rechazada.')
                return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 })
            }
        }

        console.log(`[PayPal Webhook] Evento recibido: ${eventType}`)

        // 2. Manejo del evento de captura completada
        if (eventType === 'PAYMENT.CAPTURE.COMPLETED') {
            const rawCaptureId = resource?.id
            const rawOrderId = resource?.supplementary_data?.related_ids?.order_id

            const validOrderId = isValidPayPalId(rawOrderId) ? rawOrderId.trim() : null
            const validCaptureId = isValidPayPalId(rawCaptureId) ? rawCaptureId.trim() : null

            if (!validOrderId && !validCaptureId) {
                return NextResponse.json({ status: 'ignored', reason: 'Identificadores ausentes o inválidos' })
            }

            const supabase = createServiceClient()

            // Buscar el pago de forma parametrizada segura (sin interpolación en .or())
            const paymentQuery = validOrderId
                ? supabase.from('payments').select('*').eq('paypal_order_id', validOrderId)
                : supabase.from('payments').select('*').eq('paypal_capture_id', validCaptureId!)

            const { data: payment, error: findError } = await paymentQuery.maybeSingle()

            if (findError || !payment) {
                console.warn('[PayPal Webhook] No se encontró pago local para la captura:', {
                    orderId: validOrderId,
                    captureId: validCaptureId,
                })
                return NextResponse.json({ status: 'ok', note: 'Referencia de pago no encontrada localmente' })
            }

            if (payment.status === 'approved' || payment.status === 'completed') {
                return NextResponse.json({ status: 'ok', note: 'El pago ya estaba aprobado' })
            }

            // 3. Defensa en profundidad: Verificar servidor-a-servidor contra PayPal OAuth2 API
            const orderIdToVerify = validOrderId || payment.paypal_order_id
            if (!isValidPayPalId(orderIdToVerify)) {
                return NextResponse.json(
                    { error: 'El registro local no posee un paypal_order_id verificable.' },
                    { status: 400 }
                )
            }

            const verifiedOrder = await getPayPalOrderDetails(orderIdToVerify)
            const purchaseUnit = verifiedOrder?.purchase_units?.[0]
            const verifiedCapture = purchaseUnit?.payments?.captures?.find(
                (c: { status?: string }) => c.status === 'COMPLETED'
            ) || purchaseUnit?.payments?.captures?.[0]

            if (verifiedOrder?.status !== 'COMPLETED' || verifiedCapture?.status !== 'COMPLETED') {
                console.warn('[PayPal Webhook] Orden no aparece COMPLETED al consultar PayPal directamente:', {
                    orderId: orderIdToVerify,
                    orderStatus: verifiedOrder?.status,
                })
                return NextResponse.json({ error: 'Order not completed on PayPal' }, { status: 400 })
            }

            const verifiedCurrency = (verifiedCapture?.amount?.currency_code || 'MXN').toUpperCase()
            const expectedCurrency = (payment.currency || 'MXN').toUpperCase()
            if (verifiedCurrency !== expectedCurrency) {
                console.error('[PayPal Webhook] Moneda verificada no coincide:', {
                    orderId: orderIdToVerify,
                    verifiedCurrency,
                    expectedCurrency,
                })
                return NextResponse.json({ error: 'Payment currency mismatch' }, { status: 400 })
            }

            const verifiedAmount = Number(verifiedCapture?.amount?.value)
            const expectedAmount = Number(payment.amount)
            if (!Number.isFinite(verifiedAmount) || verifiedAmount + 0.01 < expectedAmount) {
                console.error('[PayPal Webhook] Monto verificado inferior al esperado:', {
                    orderId: orderIdToVerify,
                    verifiedAmount,
                    expectedAmount,
                })
                return NextResponse.json({ error: 'Payment amount mismatch' }, { status: 400 })
            }

            // 4. Lock optimista: solo si transiciona desde pending/in_process → approved se activa el plan
            const { data: lockedPayment, error: lockError } = await supabase
                .from('payments')
                .update({
                    status: 'approved',
                    paypal_capture_id: verifiedCapture?.id || validCaptureId || payment.paypal_capture_id,
                    paypal_payer_id: verifiedOrder?.payer?.payer_id || payment.paypal_payer_id,
                    payment_method: 'paypal',
                    updated_at: new Date().toISOString(),
                    metadata: {
                        ...(typeof payment.metadata === 'object' && payment.metadata !== null ? payment.metadata : {}),
                        webhook_processed_at: new Date().toISOString(),
                        webhook_event: eventType,
                    },
                })
                .eq('id', payment.id)
                .in('status', ['pending', 'in_process'])
                .select('id')
                .maybeSingle()

            if (lockError) {
                console.error('[PayPal Webhook] Error actualizando pago:', lockError)
                return NextResponse.json({ status: 'error' }, { status: 500 })
            }

            if (!lockedPayment) {
                return NextResponse.json({ status: 'ok', note: 'El pago ya estaba aprobado por otro proceso' })
            }

            // 5. Activar membresía en el perfil del agente
            const { error: subError } = await supabase
                .rpc('update_user_subscription_after_payment', {
                    p_user_id: payment.user_id,
                    p_plan_name: payment.plan_name,
                    p_billing_period: payment.billing_period ?? 'monthly',
                })

            if (subError) {
                console.error('[PayPal Webhook] Error al activar la suscripción vía RPC:', subError)
            } else {
                console.log(`[PayPal Webhook] ✅ Suscripción activada automáticamente para el usuario ${payment.user_id}`)
            }
        } else if (eventType === 'PAYMENT.CAPTURE.REFUNDED' || eventType === 'PAYMENT.CAPTURE.REVERSED') {
            const rawCaptureId = resource?.id
            const rawOrderId = resource?.supplementary_data?.related_ids?.order_id
            const validOrderId = isValidPayPalId(rawOrderId) ? rawOrderId.trim() : null
            const validCaptureId = isValidPayPalId(rawCaptureId) ? rawCaptureId.trim() : null

            if (validOrderId || validCaptureId) {
                const supabase = createServiceClient()
                const paymentQuery = validOrderId
                    ? supabase.from('payments').select('id, user_id, plan_name, status, paypal_order_id, metadata').eq('paypal_order_id', validOrderId)
                    : supabase.from('payments').select('id, user_id, plan_name, status, paypal_order_id, metadata').eq('paypal_capture_id', validCaptureId!)

                const { data: payment } = await paymentQuery.maybeSingle()

                if (payment && payment.status !== 'refunded') {
                    // Verificar estado directamente con PayPal si tenemos orderId
                    let confirmedRefund = true
                    if (isValidPayPalId(payment.paypal_order_id)) {
                        const order = await getPayPalOrderDetails(payment.paypal_order_id)
                        const captures = order?.purchase_units?.[0]?.payments?.captures || []
                        confirmedRefund = captures.some(
                            (c: { status?: string }) =>
                                c.status === 'REFUNDED' || c.status === 'PARTIALLY_REFUNDED' || c.status === 'REVERSED'
                        )
                    }

                    if (confirmedRefund) {
                        await supabase
                            .from('payments')
                            .update({
                                status: 'refunded',
                                updated_at: new Date().toISOString(),
                                metadata: {
                                    ...(typeof payment.metadata === 'object' && payment.metadata !== null ? payment.metadata : {}),
                                    refunded_at: new Date().toISOString(),
                                    webhook_event: eventType,
                                },
                            })
                            .eq('id', payment.id)

                        // Degradar a Gratis si su plan actual coincide con el pago reembolsado
                        await supabase
                            .from('profiles')
                            .update({
                                subscription_plan: 'Gratis',
                                subscription_status: 'inactive',
                                updated_at: new Date().toISOString(),
                            })
                            .eq('id', payment.user_id)
                            .eq('subscription_plan', payment.plan_name)
                    }
                }
            }
        }

        return NextResponse.json({ status: 'ok', event: eventType })

    } catch (error: any) {
        console.error('[PayPal Webhook] Error inesperado procesando webhook:', error)
        return NextResponse.json({ status: 'error', message: error.message }, { status: 500 })
    }
}

export async function GET() {
    return NextResponse.json({ status: 'PayPal webhook endpoint activo' })
}
