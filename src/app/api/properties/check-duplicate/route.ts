import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase-server'

const EARTH_RADIUS_METERS = 6371000

function toRadians(deg: number): number {
    return (deg * Math.PI) / 180
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const dLat = toRadians(lat2 - lat1)
    const dLng = toRadians(lng2 - lng1)
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2
    return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.max(0, Math.sqrt(a))))
}

function parseFiniteNumber(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null
    const num = Number(value)
    return Number.isFinite(num) ? num : null
}

interface DuplicateMatch {
    id: string
    title: string
    location: string
    price: number
    sqft: number
    distanceMeters: number | null
    severity: 'block' | 'warn'
    reason: string
    isOwnProperty: boolean
}

export async function POST(req: NextRequest) {
    try {
        const supabase = await createClient()
        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json({ error: 'Sesión no válida o expirada.' }, { status: 401 })
        }

        const body = await req.json().catch(() => ({}))
        const propertyType = typeof body?.propertyType === 'string' ? body.propertyType.trim() : ''

        if (propertyType.toLowerCase() !== 'terreno') {
            return NextResponse.json({ status: 'ok', matches: [] })
        }

        const excludeId = typeof body?.excludeId === 'string' && body.excludeId.trim() ? body.excludeId.trim() : null
        const title = typeof body?.title === 'string' ? body.title.trim() : ''
        const location = typeof body?.location === 'string' ? body.location.trim() : ''
        const municipioClave = typeof body?.municipio_clave === 'string' ? body.municipio_clave.trim() : ''
        const colonia = typeof body?.colonia === 'string' ? body.colonia.trim() : ''
        const sqft = parseFiniteNumber(body?.sqft) ?? 0
        const price = parseFiniteNumber(body?.price) ?? 0
        const latitude = parseFiniteNumber(body?.latitude)
        const longitude = parseFiniteNumber(body?.longitude)

        const serviceSupabase = createServiceClient()

        const { data: rpcRows, error: rpcError } = await serviceSupabase.rpc('check_terreno_duplicates', {
            p_exclude_id: excludeId,
            p_title: title,
            p_location: location,
            p_municipio_clave: municipioClave,
            p_colonia: colonia,
            p_sqft: sqft,
            p_price: price,
            p_latitude: latitude,
            p_longitude: longitude,
        })

        let matches: DuplicateMatch[] = []

        if (rpcError && (rpcError.code === '42883' || rpcError.code === 'PGRST202')) {
            // Fallback server-side si aún no se aplica la migración SQL
            const { data: terrenos, error: queryError } = await serviceSupabase
                .from('properties')
                .select('id, agent_id, title, location, municipio_clave, price, features, latitude, longitude')
                .eq('property_type', 'Terreno')
                .in('status', ['active', 'draft'])

            if (queryError) {
                console.error('[CheckDuplicate] Error fallback query:', queryError)
                return NextResponse.json({ error: 'No se pudo verificar duplicados.' }, { status: 500 })
            }

            const titleNorm = title.toLowerCase()
            const locNorm = location.toLowerCase()
            const colNorm = colonia.toLowerCase()

            for (const p of terrenos || []) {
                if (excludeId && p.id === excludeId) continue

                const pFeatures = (p.features || {}) as Record<string, any>
                const pSqft = parseFiniteNumber(pFeatures.sqft) ?? 0
                const pPrice = parseFiniteNumber(p.price) ?? 0
                const pColNorm = String(pFeatures.colonia || '').trim().toLowerCase()
                const pTitleNorm = String(p.title || '').trim().toLowerCase()
                const pLocNorm = String(p.location || '').trim().toLowerCase()
                const pLat = parseFiniteNumber(p.latitude)
                const pLng = parseFiniteNumber(p.longitude)

                const distM =
                    latitude !== null && longitude !== null && pLat !== null && pLng !== null
                        ? haversineMeters(latitude, longitude, pLat, pLng)
                        : null

                let severity: 'block' | 'warn' | null = null
                let reason = ''

                if (distM !== null && distM <= 15) {
                    severity = 'block'
                    reason = 'Mismas coordenadas GPS (≤ 15m)'
                } else if (locNorm && pLocNorm === locNorm && sqft > 0 && pSqft === sqft && price > 0 && pPrice === price) {
                    severity = 'block'
                    reason = 'Misma ubicación, superficie (m²) y precio'
                } else if (titleNorm && locNorm && pTitleNorm === titleNorm && pLocNorm === locNorm) {
                    severity = 'block'
                    reason = 'Mismo título y ubicación'
                } else if (distM !== null && distM > 15 && distM <= 60) {
                    severity = 'warn'
                    reason = 'Terreno muy cercano (15–60m, posible lote contiguo o duplicado)'
                } else if (
                    municipioClave &&
                    p.municipio_clave === municipioClave &&
                    colNorm &&
                    pColNorm === colNorm &&
                    sqft > 0 &&
                    pSqft > 0 &&
                    Math.abs(pSqft - sqft) / sqft <= 0.05
                ) {
                    severity = 'warn'
                    reason = 'Misma colonia y superficie similar (±5%)'
                }

                if (severity) {
                    matches.push({
                        id: p.id,
                        title: p.title || 'Terreno sin título',
                        location: p.location || '',
                        price: pPrice,
                        sqft: pSqft,
                        distanceMeters: distM !== null ? Math.round(distM) : null,
                        severity,
                        reason,
                        isOwnProperty: p.agent_id === user.id,
                    })
                }
            }

            matches.sort((a, b) => {
                if (a.severity !== b.severity) return a.severity === 'block' ? -1 : 1
                const da = a.distanceMeters ?? Number.MAX_SAFE_INTEGER
                const db = b.distanceMeters ?? Number.MAX_SAFE_INTEGER
                return da - db
            })
            matches = matches.slice(0, 5)
        } else if (rpcError) {
            console.error('[CheckDuplicate] Error RPC:', rpcError)
            return NextResponse.json({ error: 'No se pudo verificar duplicados.' }, { status: 500 })
        } else {
            matches = (rpcRows || []).map((row: any) => ({
                id: row.match_id,
                title: row.match_title || 'Terreno sin título',
                location: row.match_location || '',
                price: Number(row.match_price ?? 0),
                sqft: Number(row.match_sqft ?? 0),
                distanceMeters: row.distance_meters !== null && row.distance_meters !== undefined
                    ? Math.round(Number(row.distance_meters))
                    : null,
                severity: row.severity === 'block' ? 'block' : 'warn',
                reason: row.reason || '',
                isOwnProperty: row.match_agent_id === user.id,
            }))
        }

        const hasBlock = matches.some((m) => m.severity === 'block')
        const hasWarn = matches.some((m) => m.severity === 'warn')
        const status: 'ok' | 'warn' | 'block' = hasBlock ? 'block' : hasWarn ? 'warn' : 'ok'

        return NextResponse.json({ status, matches })
    } catch (error: any) {
        console.error('[CheckDuplicate] Error inesperado:', error)
        return NextResponse.json({ error: 'Error interno al verificar duplicados.' }, { status: 500 })
    }
}
