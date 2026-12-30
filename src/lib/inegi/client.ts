// ============================================================
// CLIENTE BASE — INEGI APIs
// Maneja autenticación, caché en Supabase y errores
// ============================================================

import { createClient } from '@/lib/supabase'
import type { InegicacheEntry } from './tipos'

const INEGI_TOKEN = process.env.INEGI_API_TOKEN
const DENUE_BASE = process.env.INEGI_DENUE_BASE_URL ?? 'https://www.inegi.org.mx/app/api/denue/v1/consulta'
const INDICADORES_BASE = process.env.INEGI_INDICADORES_BASE_URL ?? 'https://www.inegi.org.mx/app/api/indicadores/series'

// TTL del caché en horas
const CACHE_TTL_HORAS = {
    denue: 24 * 7,       // 7 días — los negocios cambian poco
    indicadores: 24,     // 1 día  — indicadores se actualizan a diario
    precios: 24 * 30,    // 30 días — precios/m² son mensuales
}

// ---- Caché ----

async function getSupabaseClient() {
    try {
        const { createServiceClient } = await import('@/lib/supabase-server')
        return createServiceClient()
    } catch {
        const { createClient } = await import('@/lib/supabase')
        return createClient()
    }
}

async function getCached<T>(key: string): Promise<{ data: T; expired: boolean } | null> {
    try {
        const supabase = await getSupabaseClient()
        const { data, error } = await supabase
            .from('inegi_cache')
            .select('data, expires_at')
            .eq('cache_key', key)
            .single()

        if (error || !data) return null

        const expired = new Date(data.expires_at) < new Date()

        let result = data.data
        if (typeof result === 'string') {
            try {
                result = JSON.parse(result)
            } catch {}
        }

        return { data: result as T, expired }
    } catch {
        return null
    }
}

async function setCache(key: string, data: unknown, ttlHoras: number): Promise<void> {
    try {
        const supabase = await getSupabaseClient()
        const expiresAt = new Date(Date.now() + ttlHoras * 60 * 60 * 1000).toISOString()

        await supabase
            .from('inegi_cache')
            .upsert(
                {
                    cache_key: key,
                    data,
                    expires_at: expiresAt,
                } satisfies Omit<InegicacheEntry, 'id'>,
                { onConflict: 'cache_key' }
            )
    } catch (err) {
        // El caché es opcional — si falla, la app sigue funcionando
        console.warn('[INEGI Cache] Error guardando caché:', err)
    }
}

function sanitizeInegiUrl(url: string): string {
    return INEGI_TOKEN ? url.replace(INEGI_TOKEN, '***') : url
}

// ---- Fetch con caché ----

export async function fetchConCache<T>(
    url: string,
    cacheKey: string,
    ttlHoras: number
): Promise<T> {
    // 1. Intentar desde caché vigente (conservar registro expirado para stale-if-error)
    const cached = await getCached<T>(cacheKey)
    if (cached && !cached.expired) return cached.data

    // 2. Llamar a la API con timeout controlado
    try {
        const res = await fetch(url, {
            headers: {
                'Accept': 'application/json',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            },
            signal: AbortSignal.timeout(8000),
            next: { revalidate: ttlHoras * 3600 }, // Next.js ISR
        })

        if (!res.ok) {
            throw new Error(`[INEGI API] Error ${res.status} en: ${sanitizeInegiUrl(url)}`)
        }

        const text = await res.text()
        let data: any
        try {
            data = JSON.parse(text)
            // Por si la API del INEGI devuelve una cadena JSON doblemente serializada
            if (typeof data === 'string') {
                try {
                    data = JSON.parse(data)
                } catch {}
            }
        } catch {
            console.error('[INEGI API] La respuesta no es un JSON válido:', text.substring(0, 200))
            throw new Error('El servidor del INEGI devolvió una respuesta inválida (no JSON).')
        }

        // 3. Guardar en caché
        await setCache(cacheKey, data, ttlHoras)

        return data as T
    } catch (err) {
        if (cached) {
            console.warn(`[INEGI Cache] Usando caché expirado (stale-if-error) para ${cacheKey}`)
            return cached.data
        }
        throw err
    }
}

// ---- Helpers de URL ----

export function denueUrl(endpoint: string): string {
    if (!INEGI_TOKEN) throw new Error('[INEGI] Falta INEGI_API_TOKEN en variables de entorno')
    return `${DENUE_BASE}/${endpoint}/${INEGI_TOKEN}`
}

export function indicadorUrl(serie: string, area: string): string {
    if (!INEGI_TOKEN) throw new Error('[INEGI] Falta INEGI_API_TOKEN en variables de entorno')
    return `${INDICADORES_BASE}/${serie}/es/${area}/false/json`
}

export { CACHE_TTL_HORAS }
