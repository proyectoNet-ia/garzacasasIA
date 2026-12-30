import { NextResponse } from 'next/server'
import { getServiciosCercanos } from '@/lib/inegi/denue'

/**
 * API para obtener servicios cercanos (DENUE) por coordenadas
 * GET /api/inegi/servicios?lat=19.7006&lng=-101.1863&radio=500
 */
export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url)
        const lat = parseFloat(searchParams.get('lat') || '')
        const lng = parseFloat(searchParams.get('lng') || '')
        const rawRadio = parseInt(searchParams.get('radio') || '500', 10)
        const radio = Number.isFinite(rawRadio) ? Math.min(5000, Math.max(100, rawRadio)) : 500

        if (
            isNaN(lat) || isNaN(lng) ||
            lat < -90 || lat > 90 ||
            lng < -180 || lng > 180
        ) {
            return NextResponse.json(
                { error: 'Latitud y longitud son requeridas y deben ser coordenadas válidas' },
                { status: 400 }
            )
        }

        const servicios = await getServiciosCercanos(lat, lng, radio)
        return NextResponse.json(servicios)
    } catch (error: any) {
        console.error('[API Servicios] Error controlado:', error?.message)

        return NextResponse.json(
            {
                error: 'Servicios no disponibles temporalmente',
                fallback: true
            },
            { status: 200 }
        )
    }
}
