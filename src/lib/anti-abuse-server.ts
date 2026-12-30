import { createHash } from 'node:crypto'
import { createServiceClient } from '@/lib/supabase-server'
import { normalizeCanonicalEmail, normalizePhoneLast10 } from '@/lib/anti-abuse'

export function sha256Hex(value: string): string {
    return createHash('sha256').update(value).digest('hex')
}

export interface FreePlanClaimInput {
    email?: string | null
    phone?: string | null
    whatsapp?: string | null
    userId?: string | null
}

/**
 * Registra en public.free_plan_claims los hashes SHA-256 de correo canónico y teléfono/WhatsApp
 * para impedir que una misma identidad reutilice el periodo gratuito tras borrar su cuenta.
 * Tolerante a duplicados (23505) y a migración pendiente (42P01).
 */
export async function recordFreePlanClaim({
    email,
    phone,
    whatsapp,
    userId,
}: FreePlanClaimInput): Promise<void> {
    try {
        const canonicalEmail = email ? normalizeCanonicalEmail(email) : null
        const emailHash = canonicalEmail ? sha256Hex(canonicalEmail) : null

        const phoneLast10 = normalizePhoneLast10(phone)
        const waLast10 = normalizePhoneLast10(whatsapp)
        const primaryPhone = phoneLast10 || waLast10
        const primaryPhoneHash = primaryPhone ? sha256Hex(primaryPhone) : null

        if (!emailHash && !primaryPhoneHash) return

        const serviceSupabase = createServiceClient()

        const { error: firstError } = await serviceSupabase
            .from('free_plan_claims')
            .insert({
                email_hash: emailHash,
                phone_hash: primaryPhoneHash,
                original_user_id: userId || null,
            })

        if (firstError && firstError.code !== '23505' && firstError.code !== '42P01') {
            console.warn('[AntiAbuse] Error registrando claim principal:', firstError.message)
        }

        // Si el WhatsApp difiere del teléfono principal, guardar también su huella
        if (waLast10 && waLast10 !== primaryPhone) {
            const waHash = sha256Hex(waLast10)
            const { error: waError } = await serviceSupabase
                .from('free_plan_claims')
                .insert({
                    email_hash: null,
                    phone_hash: waHash,
                    original_user_id: userId || null,
                })

            if (waError && waError.code !== '23505' && waError.code !== '42P01') {
                console.warn('[AntiAbuse] Error registrando claim WhatsApp:', waError.message)
            }
        }
    } catch (error: any) {
        console.warn('[AntiAbuse] Aviso inesperado en recordFreePlanClaim:', error?.message)
    }
}
