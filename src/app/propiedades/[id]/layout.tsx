import { cache } from 'react'
import type { Metadata } from 'next'
import { createClient } from '@supabase/supabase-js'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://garzacasas.com'

interface Props {
    params: Promise<{ id: string }>
}

const getPublicPropertyForSeo = cache(async (id: string) => {
    const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    const { data: property } = await supabase
        .from('properties')
        .select('id, title, description, location, price, property_type, listing_type, main_image_url, images, features, latitude, longitude, updated_at')
        .eq('id', id)
        .eq('status', 'active')
        .maybeSingle()

    return property || null
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    try {
        const { id } = await params
        const property = await getPublicPropertyForSeo(id)

        if (!property) {
            return {
                title: 'Propiedad no encontrada',
                robots: { index: false, follow: false },
            }
        }

        const features = (property.features as any) || {}
        const priceFormatted = property.price
            ? `$${Number(property.price).toLocaleString('es-MX')} MXN`
            : 'Precio a consultar'

        const title = property.title
        const description = property.description?.substring(0, 155) ||
            `${property.property_type} en ${property.listing_type} en ${property.location}. ${priceFormatted}. ${features.beds ? `${features.beds} hab.` : ''} ${features.baths ? `${features.baths} baños.` : ''} ${features.sqft ? `${features.sqft} m².` : ''}`

        const images = property.main_image_url
            ? [{ url: property.main_image_url, width: 1200, height: 630, alt: title }]
            : [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'Garza Casas' }]

        return {
            title,
            description,
            alternates: {
                canonical: `${siteUrl}/propiedades/${id}`,
            },
            openGraph: {
                type: 'article',
                locale: 'es_MX',
                url: `${siteUrl}/propiedades/${id}`,
                title,
                description,
                siteName: 'Garza Casas',
                images,
            },
            twitter: {
                card: 'summary_large_image',
                title,
                description,
                images: [property.main_image_url || '/opengraph-image'],
            },
        }
    } catch {
        return { title: 'Propiedad | Garza Casas' }
    }
}

export default async function PropertyDetailLayout({
    children,
    params,
}: {
    children: React.ReactNode
    params: Promise<{ id: string }>
}) {
    let jsonLd: Record<string, any> | null = null
    try {
        const { id } = await params
        const property = await getPublicPropertyForSeo(id)
        if (property) {
            const features = (property.features as any) || {}
            const images = [
                property.main_image_url,
                ...(Array.isArray(property.images) ? property.images : []),
            ].filter(Boolean)

            jsonLd = {
                '@context': 'https://schema.org',
                '@type': 'RealEstateListing',
                name: property.title,
                description: property.description?.substring(0, 250) || undefined,
                url: `${siteUrl}/propiedades/${id}`,
                image: images.length > 0 ? images : undefined,
                dateModified: property.updated_at || undefined,
                offers: {
                    '@type': 'Offer',
                    price: property.price ? Number(property.price) : undefined,
                    priceCurrency: 'MXN',
                    availability: 'https://schema.org/InStock',
                    url: `${siteUrl}/propiedades/${id}`,
                },
                ...(property.location
                    ? {
                        address: {
                            '@type': 'PostalAddress',
                            addressLocality: property.location,
                            addressCountry: 'MX',
                        },
                    }
                    : {}),
                ...(property.latitude && property.longitude
                    ? {
                        geo: {
                            '@type': 'GeoCoordinates',
                            latitude: Number(property.latitude),
                            longitude: Number(property.longitude),
                        },
                    }
                    : {}),
                ...(Number(features.sqft) > 0
                    ? {
                        floorSize: {
                            '@type': 'QuantitativeValue',
                            value: Number(features.sqft),
                            unitCode: 'MTK',
                        },
                    }
                    : {}),
                ...(Number(features.beds) > 0 ? { numberOfRooms: Number(features.beds) } : {}),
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
