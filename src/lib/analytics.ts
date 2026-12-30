// Analytics tracking utilities for property views and interactions

import { createClient } from '@/lib/supabase-client'

export const COOKIE_CONSENT_KEY = 'gc_cookie_consent'
export const USER_PREFERENCES_KEY = 'gc_user_preferences'

export interface UserAffinityProfile {
    propertyTypes: Record<string, number>
    listingTypes: Record<string, number>
    cities: Record<string, number>
    priceSum: number
    priceCount: number
    updatedAt: number
}

export function hasAnalyticsConsent(): boolean {
    if (typeof window === 'undefined') return false
    try {
        return localStorage.getItem(COOKIE_CONSENT_KEY) === 'accepted'
    } catch {
        return false
    }
}

function extractCityKey(location?: string | null): string {
    if (!location) return ''
    return location.split(',')[0]?.trim().toLocaleLowerCase('es-MX') || ''
}

/**
 * Guarda afinidad de navegación en localStorage (solo con consentimiento de cookies).
 */
export function recordUserAffinity(
    signal: {
        propertyType?: string | null
        listingType?: string | null
        location?: string | null
        price?: number | null
    },
    weight: number = 1
) {
    if (!hasAnalyticsConsent()) return
    try {
        const raw = localStorage.getItem(USER_PREFERENCES_KEY)
        const current: UserAffinityProfile = raw
            ? JSON.parse(raw)
            : { propertyTypes: {}, listingTypes: {}, cities: {}, priceSum: 0, priceCount: 0, updatedAt: Date.now() }

        if (signal.propertyType) {
            const key = signal.propertyType.trim()
            current.propertyTypes[key] = (current.propertyTypes[key] || 0) + weight
        }
        if (signal.listingType) {
            const key = signal.listingType.trim()
            current.listingTypes[key] = (current.listingTypes[key] || 0) + weight
        }
        const city = extractCityKey(signal.location)
        if (city) {
            current.cities[city] = (current.cities[city] || 0) + weight
        }
        if (typeof signal.price === 'number' && signal.price > 0) {
            current.priceSum += signal.price * weight
            current.priceCount += weight
        }
        current.updatedAt = Date.now()
        localStorage.setItem(USER_PREFERENCES_KEY, JSON.stringify(current))
    } catch {
        // Ignorar errores de cuota o almacenamiento privado
    }
}

export function getUserAffinity(): UserAffinityProfile | null {
    if (!hasAnalyticsConsent()) return null
    try {
        const raw = localStorage.getItem(USER_PREFERENCES_KEY)
        if (!raw) return null
        const parsed = JSON.parse(raw) as UserAffinityProfile
        const hasSignals =
            Object.keys(parsed.propertyTypes || {}).length > 0 ||
            Object.keys(parsed.cities || {}).length > 0 ||
            Object.keys(parsed.listingTypes || {}).length > 0
        return hasSignals ? parsed : null
    } catch {
        return null
    }
}

export function scorePropertyByAffinity(property: any, affinity: UserAffinityProfile): number {
    let score = 0
    if (property.property_type && affinity.propertyTypes[property.property_type]) {
        score += affinity.propertyTypes[property.property_type] * 3
    }
    if (property.listing_type && affinity.listingTypes[property.listing_type]) {
        score += affinity.listingTypes[property.listing_type] * 2
    }
    const city = extractCityKey(property.location)
    if (city && affinity.cities[city]) {
        score += affinity.cities[city] * 4
    }
    if (affinity.priceCount > 0 && typeof property.price === 'number' && property.price > 0) {
        const avgPrice = affinity.priceSum / affinity.priceCount
        const diffRatio = Math.abs(property.price - avgPrice) / avgPrice
        if (diffRatio <= 0.35) score += 2
    }
    return score
}

/**
 * Track a property view (gated by explicit cookie consent)
 */
export async function trackPropertyView(propertyId: string, agentId: string) {
    if (!propertyId || !agentId || !hasAnalyticsConsent()) return

    const supabase = createClient()

    try {
        let sessionId = localStorage.getItem('analytics_session_id')
        if (!sessionId) {
            sessionId = `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
            localStorage.setItem('analytics_session_id', sessionId)
        }

        const { error } = await supabase.from('property_views').insert({
            property_id: propertyId,
            agent_id: agentId,
            session_id: sessionId,
            user_agent: navigator.userAgent,
            referrer: document.referrer || null
        })

        if (error) {
            console.error('Supabase error tracking view:', {
                message: error.message,
                details: error.details,
                hint: error.hint,
                code: error.code
            })
        }
    } catch (error) {
        console.error('Unexpected error tracking property view:', error)
    }
}

/**
 * Track a property interaction (WhatsApp click, phone click, etc. — gated by consent)
 */
export async function trackPropertyInteraction(
    propertyId: string,
    agentId: string,
    interactionType: 'whatsapp_click' | 'phone_click' | 'email_click' | 'share' | 'favorite' | 'compare_add',
    metadata?: Record<string, any>
) {
    if (!propertyId || !agentId || !hasAnalyticsConsent()) return

    const supabase = createClient()

    try {
        let sessionId = localStorage.getItem('analytics_session_id')
        if (!sessionId) {
            sessionId = `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
            localStorage.setItem('analytics_session_id', sessionId)
        }

        const { error } = await supabase.from('property_interactions').insert({
            property_id: propertyId,
            agent_id: agentId,
            interaction_type: interactionType,
            session_id: sessionId,
            metadata: metadata || {}
        })

        if (error) {
            console.error('Supabase error tracking interaction:', {
                message: error.message,
                details: error.details,
                hint: error.hint,
                code: error.code
            })
        }
    } catch (error) {
        console.error('Unexpected error tracking property interaction:', error)
    }
}

/**
 * Get agent statistics from cache
 */
export async function getAgentStats(agentId: string) {
    const supabase = createClient()

    try {
        const { data, error } = await supabase
            .from('agent_stats_cache')
            .select('agent_id, total_properties, total_views, total_whatsapp_clicks, total_phone_clicks, total_favorites, avg_views_per_property, last_updated')
            .eq('agent_id', agentId)
            .maybeSingle()

        if (error) {
            console.error('Supabase error fetching agent stats:', {
                message: error.message,
                details: error.details,
                hint: error.hint,
                code: error.code
            })
            return null
        }

        return data
    } catch (error) {
        console.error('Unexpected error fetching agent stats:', error)
        return null
    }
}

/**
 * Refresh agent statistics cache
 */
export async function refreshAgentStats(agentId: string) {
    const supabase = createClient()

    try {
        const { error } = await supabase.rpc('refresh_agent_stats_cache', {
            target_agent_id: agentId
        })

        if (error) {
            console.error('Supabase error refreshing stats:', {
                message: error.message,
                details: error.details,
                hint: error.hint,
                code: error.code
            })
        }
    } catch (error) {
        console.error('Unexpected error refreshing agent stats:', error)
    }
}

/**
 * Get detailed property analytics for a specific property
 */
export async function getPropertyAnalytics(propertyId: string) {
    const supabase = createClient()

    try {
        const { count: viewCount } = await supabase
            .from('property_views')
            .select('*', { count: 'exact', head: true })
            .eq('property_id', propertyId)

        const { data: interactions } = await supabase
            .from('property_interactions')
            .select('interaction_type')
            .eq('property_id', propertyId)

        const interactionCounts = interactions?.reduce((acc: any, curr: any) => {
            acc[curr.interaction_type] = (acc[curr.interaction_type] || 0) + 1
            return acc
        }, {}) || {}

        const thirtyDaysAgo = new Date()
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

        const { data: recentViews } = await supabase
            .from('property_views')
            .select('viewed_at')
            .eq('property_id', propertyId)
            .gte('viewed_at', thirtyDaysAgo.toISOString())
            .order('viewed_at', { ascending: true })

        return {
            totalViews: viewCount || 0,
            interactions: interactionCounts,
            recentViews: recentViews || []
        }
    } catch (error) {
        console.error('Error fetching property analytics:', error)
        return null
    }
}

/**
 * Get agent's top performing properties
 */
export async function getTopProperties(agentId: string, limit: number = 5) {
    const supabase = createClient()

    try {
        const { data: properties } = await supabase
            .from('properties')
            .select(`
                id,
                title,
                main_image_url,
                price,
                location
            `)
            .eq('agent_id', agentId)
            .eq('status', 'active')

        if (!properties || properties.length === 0) return []

        const propIds = properties.map((p) => p.id)
        const [{ data: viewRows }, { data: interactionRows }] = await Promise.all([
            supabase.from('property_views').select('property_id').in('property_id', propIds),
            supabase.from('property_interactions').select('property_id').in('property_id', propIds),
        ])

        const viewsByProp = new Map<string, number>()
        for (const row of viewRows || []) {
            viewsByProp.set(row.property_id, (viewsByProp.get(row.property_id) || 0) + 1)
        }
        const interactionsByProp = new Map<string, number>()
        for (const row of interactionRows || []) {
            interactionsByProp.set(row.property_id, (interactionsByProp.get(row.property_id) || 0) + 1)
        }

        const propertiesWithStats = properties.map((property) => ({
            ...property,
            views: viewsByProp.get(property.id) || 0,
            interactions: interactionsByProp.get(property.id) || 0
        }))

        return propertiesWithStats
            .sort((a, b) => b.views - a.views)
            .slice(0, limit)
    } catch (error) {
        console.error('Error fetching top properties:', error)
        return []
    }
}
