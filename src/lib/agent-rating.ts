import { isPaidVerifiedAgent, normalizePhoneLast10, type VerifiableAgentProfile } from '@/lib/anti-abuse'

export interface AgentRatingProfile extends VerifiableAgentProfile {
    avatar_url?: string | null
    phone?: string | null
    whatsapp?: string | null
    bio?: string | null
    company_name?: string | null
    created_at?: string | null
}

export interface AgentRatingCriterion {
    key: 'profile_contact' | 'properties' | 'premium_plan' | 'tenure' | 'verified_identity'
    label: string
    earned: number
    max: number
    completed: boolean
    hint: string
}

export interface AgentRatingResult {
    score: number
    formatted: string
    base: number
    criteria: AgentRatingCriterion[]
}

const BASE_SCORE = 3.0
const MAX_PER_CRITERION = 0.4

function hasRealAvatar(url?: string | null): boolean {
    if (!url || typeof url !== 'string') return false
    const trimmed = url.trim()
    if (!trimmed) return false
    return !trimmed.includes('ui-avatars.com')
}

function roundOneDecimal(val: number): number {
    return Math.round(val * 10) / 10
}

/**
 * Evalúa la calificación del agente (base 3.0 hasta 5.0 ★) con 5 criterios objetivos (+0.4 c/u):
 * 1. Foto de perfil real y contacto verificado
 * 2. Propiedades activas registradas
 * 3. Paquete Premium vigente
 * 4. Antigüedad en la plataforma
 * 5. Cuenta verificada e identidad profesional
 */
export function calculateAgentRating(
    agent?: AgentRatingProfile | null,
    activePropertiesCount: number = 0
): AgentRatingResult {
    if (!agent) {
        return {
            score: BASE_SCORE,
            formatted: BASE_SCORE.toFixed(1),
            base: BASE_SCORE,
            criteria: [],
        }
    }

    // 1. Foto de perfil + datos de contacto válidos (10 dígitos)
    const hasAvatar = hasRealAvatar(agent.avatar_url)
    const hasValidContact = Boolean(normalizePhoneLast10(agent.whatsapp) || normalizePhoneLast10(agent.phone))
    const c1Earned = (hasAvatar ? 0.2 : 0) + (hasValidContact ? 0.2 : 0)
    const c1Hint = !hasAvatar && !hasValidContact
        ? 'Sube una foto real y registra tu WhatsApp o teléfono'
        : !hasAvatar
            ? 'Sube una foto de perfil real'
            : !hasValidContact
                ? 'Registra un teléfono o WhatsApp válido a 10 dígitos'
                : 'Foto real y contacto directo completos'

    // 2. Propiedades activas registradas
    const count = Math.max(0, Number(activePropertiesCount) || 0)
    const c2Earned = count >= 3 ? 0.4 : count >= 1 ? 0.2 : 0
    const c2Hint = count >= 3
        ? `${count} propiedades activas publicadas`
        : count >= 1
            ? `${count} propiedad activa (publica 3 o más para puntaje máximo)`
            : 'Publica tu primera propiedad activa'

    // 3. Paquete Premium vigente
    const isVerified = isPaidVerifiedAgent(agent)
    const plan = (agent.subscription_plan || '').trim().toLowerCase()
    const isTopPlan =
        agent.role === 'admin' ||
        Boolean(agent.is_unlimited) ||
        plan.includes('platino') ||
        plan.includes('anual') ||
        plan.includes('enterprise') ||
        plan.includes('ilimitado')
    const c3Earned = !isVerified ? 0 : isTopPlan ? 0.4 : 0.2
    const c3Hint = !isVerified
        ? 'Activa un plan de paga (Pro o Platino)'
        : isTopPlan
            ? `Plan ${agent.subscription_plan || 'Premium'} activo`
            : `Plan ${agent.subscription_plan || 'Pro'} activo (Platino/Anual otorga máximo)`

    // 4. Antigüedad en la plataforma
    let daysOld = 0
    if (agent.created_at) {
        const createdMs = new Date(agent.created_at).getTime()
        if (Number.isFinite(createdMs)) {
            daysOld = Math.max(0, Math.floor((Date.now() - createdMs) / 86400000))
        }
    }
    const c4Earned = daysOld >= 180 ? 0.4 : daysOld >= 30 ? 0.2 : 0
    const c4Hint = daysOld >= 180
        ? 'Más de 6 meses de trayectoria en Garza Casas'
        : daysOld >= 30
            ? `${daysOld} días en plataforma (máximo a los 6 meses)`
            : 'Trayectoria inicial (< 30 días en plataforma)'

    // 5. Cuenta verificada e identidad profesional
    const hasProfessionalBio = Boolean(agent.company_name?.trim() || agent.bio?.trim())
    const c5Earned = (isVerified ? 0.2 : 0) + (hasProfessionalBio ? 0.2 : 0)
    const c5Hint = isVerified && hasProfessionalBio
        ? 'Insignia verificada e identidad comercial completa'
        : !isVerified
            ? 'Requiere cuenta con plan verificado vigente'
            : 'Completa tu inmobiliaria o biografía en tu perfil'

    const criteria: AgentRatingCriterion[] = [
        {
            key: 'profile_contact',
            label: 'Foto y contacto verificado',
            earned: roundOneDecimal(c1Earned),
            max: MAX_PER_CRITERION,
            completed: c1Earned >= MAX_PER_CRITERION,
            hint: c1Hint,
        },
        {
            key: 'properties',
            label: 'Propiedades registradas',
            earned: roundOneDecimal(c2Earned),
            max: MAX_PER_CRITERION,
            completed: c2Earned >= MAX_PER_CRITERION,
            hint: c2Hint,
        },
        {
            key: 'premium_plan',
            label: 'Paquete Premium',
            earned: roundOneDecimal(c3Earned),
            max: MAX_PER_CRITERION,
            completed: c3Earned >= MAX_PER_CRITERION,
            hint: c3Hint,
        },
        {
            key: 'tenure',
            label: 'Antigüedad',
            earned: roundOneDecimal(c4Earned),
            max: MAX_PER_CRITERION,
            completed: c4Earned >= MAX_PER_CRITERION,
            hint: c4Hint,
        },
        {
            key: 'verified_identity',
            label: 'Cuenta verificada',
            earned: roundOneDecimal(c5Earned),
            max: MAX_PER_CRITERION,
            completed: c5Earned >= MAX_PER_CRITERION,
            hint: c5Hint,
        },
    ]

    const bonus = criteria.reduce((sum, item) => sum + item.earned, 0)
    const score = Math.min(5.0, roundOneDecimal(BASE_SCORE + bonus))

    return {
        score,
        formatted: score.toFixed(1),
        base: BASE_SCORE,
        criteria,
    }
}
