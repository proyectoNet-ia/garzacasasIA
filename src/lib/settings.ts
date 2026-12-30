import { cache } from 'react'
import { createClient as createBrowserClient } from '@/lib/supabase-client'

export const DEFAULT_CONTACT_CONFIG = {
    phone: "+52 (55) 1234-5678",
    email: "contacto@garzacasas.com",
    whatsapp: "https://wa.me/525512345678",
    instagram: "https://instagram.com",
    facebook: "https://facebook.com",
    linkedin: "",
    twitter: "",
    youtube: "",
}

const ALL_SETTINGS_COLUMNS =
    'hero_title, hero_subtitle, hero_image_url, site_icon_url, logo_on_dark_url, logo_on_light_url, contact_phone, contact_email, contact_whatsapp, social_instagram, social_facebook, social_linkedin, social_twitter, social_youtube, seo_title, seo_description, seo_keywords'

const FALLBACK_SETTINGS_COLUMNS =
    'hero_title, hero_subtitle, hero_image_url, social_instagram, social_facebook, social_linkedin, social_twitter, social_youtube, seo_title, seo_description, seo_keywords'

// Caché ligero en memoria para navegación en cliente (TTL 60s)
const CLIENT_CACHE_TTL_MS = 60 * 1000
let clientCache: { data: Record<string, any> | null; expiresAt: number } | null = null

async function querySiteSettingsRow(): Promise<Record<string, any> | null> {
    const supabase = createBrowserClient()
    let result: any = await supabase
        .from('site_settings')
        .select(ALL_SETTINGS_COLUMNS)
        .eq('id', 1)
        .maybeSingle()

    if (result?.error) {
        result = await supabase
            .from('site_settings')
            .select(FALLBACK_SETTINGS_COLUMNS)
            .eq('id', 1)
            .maybeSingle()
    }

    if (result?.error || !result?.data) return null
    return result.data as Record<string, any>
}

// Deduplicación por request en servidor con React.cache
const fetchSiteSettingsRowServer = typeof cache === 'function'
    ? cache(querySiteSettingsRow)
    : querySiteSettingsRow

async function fetchSiteSettingsRow(): Promise<Record<string, any> | null> {
    if (typeof window !== 'undefined') {
        const now = Date.now()
        if (clientCache && clientCache.expiresAt > now) {
            return clientCache.data
        }
        const row = await querySiteSettingsRow()
        clientCache = { data: row, expiresAt: now + CLIENT_CACHE_TTL_MS }
        return row
    }
    return fetchSiteSettingsRowServer()
}

export async function getSiteSettings(key: string): Promise<any> {
    try {
        const settings = await fetchSiteSettingsRow()

        if (!settings) {
            if (key === 'contact_config') return DEFAULT_CONTACT_CONFIG
            return null
        }

        if (key === 'hero_config') {
            return {
                title: settings.hero_title || '',
                subtitle: settings.hero_subtitle || '',
                image_url: settings.hero_image_url || ''
            }
        }

        if (key === 'contact_config') {
            return {
                phone: settings.contact_phone || DEFAULT_CONTACT_CONFIG.phone,
                email: settings.contact_email || DEFAULT_CONTACT_CONFIG.email,
                whatsapp: settings.contact_whatsapp || DEFAULT_CONTACT_CONFIG.whatsapp,
                instagram: settings.social_instagram || DEFAULT_CONTACT_CONFIG.instagram,
                facebook: settings.social_facebook || DEFAULT_CONTACT_CONFIG.facebook,
                linkedin: settings.social_linkedin || DEFAULT_CONTACT_CONFIG.linkedin,
                twitter: settings.social_twitter || DEFAULT_CONTACT_CONFIG.twitter,
                youtube: settings.social_youtube || DEFAULT_CONTACT_CONFIG.youtube
            }
        }

        if (key === 'brand_config') {
            return {
                onDark: settings.logo_on_dark_url || null,
                onLight: settings.logo_on_light_url || null
            }
        }

        if (key === 'icon_config') {
            return {
                site_icon_url: settings.site_icon_url || null
            }
        }

        if (key === 'seo_config') {
            return {
                title: settings.seo_title || '',
                description: settings.seo_description || '',
                keywords: settings.seo_keywords || ''
            }
        }

        return settings
    } catch (e) {
        console.error("Critical error fetching site settings:", e)
        return null
    }
}
