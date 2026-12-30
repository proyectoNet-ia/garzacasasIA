/**
 * Utilidades anti-abuso seguras para cliente y servidor (sin node:crypto).
 */

export const DISPOSABLE_EMAIL_DOMAINS = new Set([
    'yopmail.com',
    'yopmail.fr',
    'yopmail.net',
    '10minutemail.com',
    'tempmail.com',
    'temp-mail.org',
    'tempmailo.com',
    'guerrillamail.com',
    'guerrillamail.net',
    'guerrillamail.org',
    'sharklasers.com',
    'mailinator.com',
    'trashmail.com',
    'getnada.com',
    'dispostable.com',
    'mohmal.com',
    'maildrop.cc',
    'fakeinbox.com',
    'throwawaymail.com',
    'mintemail.com',
    'burnermail.io',
    'emailondeck.com',
    'mailnesia.com',
    'mytemp.email',
    'inboxbear.com',
    'spamgourmet.com',
    'moakt.com',
    'mailcatch.com',
    'dropmail.me',
    'harakirimail.com',
])

const GMAIL_DOMAINS = new Set(['gmail.com', 'googlemail.com'])

const PLUS_ALIAS_DOMAINS = new Set([
    'outlook.com',
    'outlook.es',
    'hotmail.com',
    'hotmail.es',
    'live.com',
    'live.com.mx',
    'yahoo.com',
    'yahoo.com.mx',
    'icloud.com',
    'me.com',
    'proton.me',
    'protonmail.com',
])

/**
 * Normaliza un correo a su forma canónica para detectar alias (+tag) y puntos en Gmail.
 */
export function normalizeCanonicalEmail(email: string): string {
    const trimmed = email.trim().toLowerCase()
    const atIndex = trimmed.lastIndexOf('@')
    if (atIndex === -1) return trimmed

    let local = trimmed.slice(0, atIndex)
    let domain = trimmed.slice(atIndex + 1)

    if (GMAIL_DOMAINS.has(domain)) {
        domain = 'gmail.com'
        const plusIdx = local.indexOf('+')
        if (plusIdx !== -1) local = local.slice(0, plusIdx)
        local = local.replace(/\./g, '')
    } else if (PLUS_ALIAS_DOMAINS.has(domain)) {
        const plusIdx = local.indexOf('+')
        if (plusIdx !== -1) local = local.slice(0, plusIdx)
    }

    return `${local}@${domain}`
}

/**
 * Detecta dominios de correo temporal / desechable.
 */
export function isDisposableEmail(email: string): boolean {
    const trimmed = email.trim().toLowerCase()
    const atIndex = trimmed.lastIndexOf('@')
    if (atIndex === -1) return false
    const domain = trimmed.slice(atIndex + 1)
    return DISPOSABLE_EMAIL_DOMAINS.has(domain)
}

/**
 * Extrae los últimos 10 dígitos de un número telefónico (normalización MX / US).
 */
export function normalizePhoneLast10(phone?: string | null): string | null {
    if (!phone) return null
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 10) return null
    return digits.slice(-10)
}

export interface VerifiableAgentProfile {
    role?: string | null
    is_unlimited?: boolean | null
    subscription_plan?: string | null
    subscription_status?: string | null
    subscription_expires_at?: string | null
}

/**
 * Determina si un agente cuenta con insignia de "Agente Verificado"
 * (solo administradores, cuentas ilimitadas o planes de paga vigentes).
 */
export function isPaidVerifiedAgent(agent?: VerifiableAgentProfile | null): boolean {
    if (!agent) return false
    if (agent.role === 'admin' || Boolean(agent.is_unlimited)) return true

    const plan = agent.subscription_plan?.trim()
    if (!plan || plan === 'Gratis') return false
    if (agent.subscription_status === 'expired') return false

    if (agent.subscription_expires_at) {
        const expiresMs = new Date(agent.subscription_expires_at).getTime()
        if (Number.isFinite(expiresMs) && expiresMs <= Date.now()) {
            return false
        }
    }

    return true
}
