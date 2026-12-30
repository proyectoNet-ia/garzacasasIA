'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { EMPTY_BRAND_LOGOS, type BrandLogos } from '@/lib/brand'

const BrandContext = createContext<BrandLogos>(EMPTY_BRAND_LOGOS)

export function useBrandLogos(): BrandLogos {
    return useContext(BrandContext)
}

interface BrandProviderProps {
    initialLogos?: BrandLogos | null
    children: ReactNode
}

/**
 * Distribuye los logotipos configurados en /admin/cms (inyectados por SSR desde layout.tsx)
 * sin abrir conexiones WebSocket Realtime innecesarias para visitantes públicos.
 */
export function BrandProvider({ initialLogos, children }: BrandProviderProps) {
    return (
        <BrandContext.Provider value={initialLogos || EMPTY_BRAND_LOGOS}>
            {children}
        </BrandContext.Provider>
    )
}
