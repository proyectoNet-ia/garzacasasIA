import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase-server'

const ALLOWED_MAPS_HOSTS = new Set([
    'maps.app.goo.gl',
    'goo.gl',
    'www.google.com',
    'google.com',
    'maps.google.com',
    'www.google.com.mx',
    'google.com.mx',
])

const SHORT_MAPS_HOSTS = new Set(['maps.app.goo.gl', 'goo.gl'])

function parseAllowedGoogleMapsUrl(rawUrl: string): URL | null {
    try {
        const parsed = new URL(rawUrl.trim())
        if (parsed.protocol !== 'https:') return null
        const host = parsed.hostname.toLowerCase()
        if (!ALLOWED_MAPS_HOSTS.has(host)) return null
        if (host === 'goo.gl' && !parsed.pathname.startsWith('/maps')) return null
        return parsed
    } catch {
        return null
    }
}

/**
 * Endpoint de Geocodificación y Extracción de Coordenadas
 * Soporta:
 * 1. Búsqueda por dirección / colonia / municipio en OpenStreetMap Nominatim (México)
 * 2. Resolución y extracción de coordenadas de enlaces de Google Maps (incluyendo maps.app.goo.gl)
 */
export async function GET(req: Request) {
    try {
        const supabase = await createClient()
        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json(
                { success: false, message: 'No autenticado.' },
                { status: 401 }
            )
        }

        const { searchParams } = new URL(req.url)
        const query = (searchParams.get('q')?.trim() || '').slice(0, 300)
        const colonia = (searchParams.get('colonia')?.trim() || '').slice(0, 120)
        const municipio = (searchParams.get('municipio')?.trim() || '').slice(0, 120)
        const estado = (searchParams.get('estado')?.trim() || '').slice(0, 80)
        const cp = (searchParams.get('cp')?.trim() || '').slice(0, 10)

        // -------------------------------------------------------------
        // CASO 1: Es una URL válida y permitida de Google Maps
        // -------------------------------------------------------------
        const parsedMapsUrl = query ? parseAllowedGoogleMapsUrl(query) : null
        if (parsedMapsUrl) {
            const coords = await extraerCoordenadasDeUrl(parsedMapsUrl)
            if (coords) {
                return NextResponse.json({
                    success: true,
                    latitude: coords.lat,
                    longitude: coords.lng,
                    source: 'google_maps_url',
                    display_name: 'Coordenadas extraídas de Google Maps'
                })
            }
        }

        // -------------------------------------------------------------
        // CASO 2: Geocodificación por Dirección / Colonia / Municipio
        // -------------------------------------------------------------
        // Construir cadenas de búsqueda con diferente nivel de especificidad
        const busquedas: string[] = []

        if (query) {
            busquedas.push(query.includes('México') || query.includes('Mexico') ? query : `${query}, México`)
        }

        // Búsqueda específica con Colonia, Municipio y Estado
        const partesEspecificas: string[] = []
        if (colonia) partesEspecificas.push(colonia)
        if (municipio) partesEspecificas.push(municipio)
        if (estado) partesEspecificas.push(estado)
        if (cp) partesEspecificas.push(`C.P. ${cp}`)
        if (partesEspecificas.length > 0) {
            busquedas.push(`${partesEspecificas.join(', ')}, México`)
        }

        // Fallback: Municipio y Estado
        if (municipio && estado) {
            busquedas.push(`${municipio}, ${estado}, México`)
        }

        for (const searchStr of busquedas) {
            try {
                const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchStr)}&countrycodes=mx&limit=1`
                const res = await fetch(nominatimUrl, {
                    headers: {
                        'User-Agent': 'GarzaCasasIA/1.0 (contacto@garzacasas.com)'
                    },
                    signal: AbortSignal.timeout(5000),
                    next: { revalidate: 86400 } // Caché de 24 horas
                })

                if (res.ok) {
                    const data = await res.json()
                    if (Array.isArray(data) && data.length > 0) {
                        const item = data[0]
                        const lat = parseFloat(item.lat)
                        const lng = parseFloat(item.lon)

                        if (!isNaN(lat) && !isNaN(lng)) {
                            return NextResponse.json({
                                success: true,
                                latitude: lat,
                                longitude: lng,
                                display_name: item.display_name,
                                source: 'osm_nominatim'
                            })
                        }
                    }
                }
            } catch (err: any) {
                console.warn('[Geocode] Falló intento:', searchStr, err.message)
            }
        }

        return NextResponse.json({
            success: false,
            message: 'No se encontraron coordenadas precisas para esta dirección.'
        }, { status: 404 })

    } catch (error: any) {
        console.error('[Geocode API Error]:', error)
        return NextResponse.json({
            success: false,
            message: error.message || 'Error interno del servidor de geolocalización'
        }, { status: 500 })
    }
}

/**
 * Helper para resolver enlaces cortos de Google Maps de forma segura (anti-SSRF)
 * validando cada salto de redirección contra la lista blanca de dominios.
 */
async function extraerCoordenadasDeUrl(initialUrl: URL): Promise<{ lat: number; lng: number } | null> {
    try {
        let currentUrl = initialUrl

        if (SHORT_MAPS_HOSTS.has(currentUrl.hostname.toLowerCase())) {
            for (let hop = 0; hop < 3; hop++) {
                const resp = await fetch(currentUrl.toString(), {
                    method: 'HEAD',
                    redirect: 'manual',
                    signal: AbortSignal.timeout(5000),
                })

                const location = resp.headers.get('location')
                if (!location || resp.status < 300 || resp.status >= 400) break

                const nextRaw = new URL(location, currentUrl).toString()
                const validatedNext = parseAllowedGoogleMapsUrl(nextRaw)
                if (!validatedNext) return null
                currentUrl = validatedNext

                if (!SHORT_MAPS_HOSTS.has(currentUrl.hostname.toLowerCase())) break
            }
        }

        const finalUrl = currentUrl.toString()

        // Patrón 1: @lat,lng,zoom (ej: /@20.346492,-102.035891,17z)
        const matchAt = finalUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/)
        if (matchAt) {
            return {
                lat: parseFloat(matchAt[1]),
                lng: parseFloat(matchAt[2])
            }
        }

        // Patrón 2: q=lat,lng o ll=lat,lng (ej: ?q=20.346492,-102.035891)
        const matchQuery = finalUrl.match(/[?&](?:q|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/)
        if (matchQuery) {
            return {
                lat: parseFloat(matchQuery[1]),
                lng: parseFloat(matchQuery[2])
            }
        }

        // Patrón 3: place/.../!3dlat!4dlng
        const matchPlace = finalUrl.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)
        if (matchPlace) {
            return {
                lat: parseFloat(matchPlace[1]),
                lng: parseFloat(matchPlace[2])
            }
        }

        return null
    } catch {
        return null
    }
}
