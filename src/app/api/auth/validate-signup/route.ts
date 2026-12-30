import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase-server'
import { isDisposableEmail, normalizeCanonicalEmail, normalizePhoneLast10 } from '@/lib/anti-abuse'
import { sha256Hex } from '@/lib/anti-abuse-server'

const RATE_WINDOW_MS = 60 * 60 * 1000 // 1 hora
const MAX_CHECKS_PER_IP = 6
const ipChecks = new Map<string, number[]>()

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function getClientIp(req: NextRequest): string {
    const forwarded = req.headers.get('x-forwarded-for')
    if (forwarded) return forwarded.split(',')[0].trim()
    return req.headers.get('x-real-ip') || 'unknown'
}

function isRateLimited(ip: string, now: number): boolean {
    const hits = (ipChecks.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS)
    if (hits.length >= MAX_CHECKS_PER_IP) {
        ipChecks.set(ip, hits)
        return true
    }
    hits.push(now)
    ipChecks.set(ip, hits)
    return false
}

export async function POST(req: NextRequest) {
    try {
        const now = Date.now()
        const ip = getClientIp(req)
        if (isRateLimited(ip, now)) {
            return NextResponse.json(
                {
                    eligible: false,
                    code: 'RATE_LIMITED',
                    error: 'Demasiados intentos de registro desde tu conexión. Intenta más tarde.',
                },
                { status: 429 }
            )
        }

        const body = await req.json().catch(() => ({}))
        const rawEmail = typeof body?.email === 'string' ? body.email.trim() : ''
        const rawPhone = typeof body?.phone === 'string' ? body.phone.trim() : ''

        if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
            return NextResponse.json(
                {
                    eligible: false,
                    code: 'INVALID_EMAIL',
                    error: 'Ingresa un correo electrónico válido.',
                },
                { status: 400 }
            )
        }

        if (isDisposableEmail(rawEmail)) {
            return NextResponse.json(
                {
                    eligible: false,
                    code: 'DISPOSABLE_EMAIL',
                    error: 'No se permiten correos temporales o desechables. Usa un correo personal o corporativo.',
                },
                { status: 400 }
            )
        }

        const phoneLast10 = normalizePhoneLast10(rawPhone)
        if (!phoneLast10) {
            return NextResponse.json(
                {
                    eligible: false,
                    code: 'INVALID_PHONE',
                    error: 'Ingresa un número de teléfono válido de 10 dígitos.',
                },
                { status: 400 }
            )
        }

        const canonicalEmail = normalizeCanonicalEmail(rawEmail)
        const emailHash = sha256Hex(canonicalEmail)
        const phoneHash = sha256Hex(phoneLast10)

        const serviceSupabase = createServiceClient()

        const { data: rpcRows, error: rpcError } = await serviceSupabase.rpc('check_signup_eligibility', {
            p_email: rawEmail.toLowerCase(),
            p_email_hash: emailHash,
            p_phone_last10: phoneLast10,
            p_phone_hash: phoneHash,
        })

        // Fallback si la migración SQL aún no se ha aplicado en Supabase
        if (rpcError && (rpcError.code === '42883' || rpcError.code === 'PGRST202')) {
            const { data: profiles } = await serviceSupabase
                .from('profiles')
                .select('id, email, phone, whatsapp, role')

            const conflictEmail = (profiles || []).find(
                (p: any) =>
                    p.role !== 'admin' &&
                    typeof p.email === 'string' &&
                    normalizeCanonicalEmail(p.email) === canonicalEmail
            )
            if (conflictEmail) {
                return NextResponse.json(
                    {
                        eligible: false,
                        code: 'EMAIL_ALREADY_REGISTERED',
                        error: 'Este correo ya está registrado. Inicia sesión o recupera tu contraseña.',
                    },
                    { status: 409 }
                )
            }

            const conflictPhone = (profiles || []).find(
                (p: any) =>
                    p.role !== 'admin' &&
                    (normalizePhoneLast10(p.phone) === phoneLast10 ||
                        normalizePhoneLast10(p.whatsapp) === phoneLast10)
            )
            if (conflictPhone) {
                return NextResponse.json(
                    {
                        eligible: false,
                        code: 'PHONE_ALREADY_REGISTERED',
                        error: 'Este número de teléfono o WhatsApp ya está registrado en otra cuenta.',
                    },
                    { status: 409 }
                )
            }

            return NextResponse.json({ eligible: true })
        }

        if (rpcError) {
            console.error('[ValidateSignup] Error RPC check_signup_eligibility:', rpcError)
            return NextResponse.json(
                {
                    eligible: false,
                    code: 'VALIDATION_ERROR',
                    error: 'No pudimos validar tus datos en este momento. Intenta nuevamente.',
                },
                { status: 500 }
            )
        }

        const result = Array.isArray(rpcRows) ? rpcRows[0] : rpcRows
        if (!result?.eligible) {
            return NextResponse.json(
                {
                    eligible: false,
                    code: result?.reason_code || 'NOT_ELIGIBLE',
                    error: result?.message || 'Este correo o teléfono ya utilizó un periodo gratuito.',
                },
                { status: 409 }
            )
        }

        return NextResponse.json({ eligible: true })
    } catch (error: any) {
        console.error('[ValidateSignup] Error inesperado:', error)
        return NextResponse.json(
            {
                eligible: false,
                code: 'SERVER_ERROR',
                error: 'No pudimos validar tus datos en este momento. Intenta nuevamente.',
            },
            { status: 500 }
        )
    }
}
