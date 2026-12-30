import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

export async function GET() {
    const timestamp = new Date().toISOString()
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !supabaseKey) {
        return NextResponse.json(
            { ok: false, status: 'misconfigured', timestamp },
            { status: 503 }
        )
    }

    try {
        const supabase = createClient(supabaseUrl, supabaseKey, {
            auth: { persistSession: false },
        })
        const { error } = await supabase
            .from('site_settings')
            .select('id', { head: true, count: 'exact' })
            .eq('id', 1)

        if (error) {
            return NextResponse.json(
                { ok: false, status: 'degraded', timestamp },
                { status: 503 }
            )
        }

        return NextResponse.json(
            { ok: true, status: 'healthy', timestamp },
            {
                status: 200,
                headers: { 'Cache-Control': 'no-store' },
            }
        )
    } catch {
        return NextResponse.json(
            { ok: false, status: 'unreachable', timestamp },
            { status: 503 }
        )
    }
}
