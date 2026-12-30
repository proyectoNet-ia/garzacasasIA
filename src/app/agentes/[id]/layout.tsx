import { cache } from 'react'
import type { Metadata } from 'next'
import { createClient } from '@supabase/supabase-js'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://garzacasas.com'

interface Props {
    params: Promise<{ id: string }>
}

const getPublicAgentForSeo = cache(async (id: string) => {
    const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    let { data: profile, error } = await supabase
        .from('public_agent_profiles')
        .select('id, full_name, bio, company_name, avatar_url, phone')
        .eq('id', id)
        .maybeSingle()

    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
        const fallback = await supabase
            .from('profiles')
            .select('id, full_name, bio, company_name, avatar_url, phone')
            .eq('id', id)
            .maybeSingle()
        profile = fallback.data
    }

    return profile || null
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    try {
        const { id } = await params
        const profile = await getPublicAgentForSeo(id)

        if (!profile) {
            return {
                title: 'Agente no encontrado',
                robots: { index: false, follow: false },
            }
        }

        const name = profile.full_name || 'Consultor Inmobiliario'
        const company = profile.company_name ? ` — ${profile.company_name}` : ''
        const title = `${name}${company}`
        const description = profile.bio?.substring(0, 155) ||
            `Perfil del agente inmobiliario ${name} en Garza Casas. Consulta sus propiedades disponibles y contáctalo directamente.`

        const images = profile.avatar_url
            ? [{ url: profile.avatar_url, width: 400, height: 400, alt: name }]
            : [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'Garza Casas' }]

        return {
            title,
            description,
            alternates: {
                canonical: `${siteUrl}/agentes/${id}`,
            },
            openGraph: {
                type: 'profile',
                locale: 'es_MX',
                url: `${siteUrl}/agentes/${id}`,
                title,
                description,
                siteName: 'Garza Casas',
                images,
            },
            twitter: {
                card: 'summary',
                title,
                description,
                images: [profile.avatar_url || '/opengraph-image'],
            },
        }
    } catch {
        return { title: 'Agente | Garza Casas' }
    }
}

export default async function AgentProfileLayout({
    children,
    params,
}: {
    children: React.ReactNode
    params: Promise<{ id: string }>
}) {
    let jsonLd: Record<string, any> | null = null
    try {
        const { id } = await params
        const profile = await getPublicAgentForSeo(id)
        if (profile) {
            jsonLd = {
                '@context': 'https://schema.org',
                '@type': 'RealEstateAgent',
                name: profile.full_name || 'Consultor Inmobiliario',
                description: profile.bio?.substring(0, 200) || undefined,
                image: profile.avatar_url || undefined,
                url: `${siteUrl}/agentes/${id}`,
                telephone: profile.phone || undefined,
            }
        }
    } catch {
        jsonLd = null
    }

    return (
        <>
            {jsonLd && (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
                />
            )}
            {children}
        </>
    )
}
