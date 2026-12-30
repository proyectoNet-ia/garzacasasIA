"use client"

import { Button } from "@/components/ui/button"
import { Heart, Scale } from "lucide-react"
import { useInteractions } from "@/providers/InteractionsProvider"
import { cn } from "@/lib/utils"
import { useState, useEffect } from "react"
import { recordUserAffinity } from "@/lib/analytics"

interface PropertyCardInteractionsProps {
    property: any
    variant: 'like' | 'compare'
}

export function PropertyCardInteractions({ property, variant }: PropertyCardInteractionsProps) {
    const { toggleFavorite, isFavorite, toggleCompare, isComparing } = useInteractions()
    const [isMounted, setIsMounted] = useState(false)

    useEffect(() => {
        setIsMounted(true)
    }, [])

    if (variant === 'like') {
        const active = isMounted && isFavorite(property.id)
        return (
            <Button
                size="icon"
                onClick={(e) => {
                    e.preventDefault()
                    if (!active) {
                        recordUserAffinity({
                            propertyType: property.property_type,
                            listingType: property.listing_type,
                            location: property.location,
                            price: property.price,
                        }, 3)
                    }
                    toggleFavorite(property.id)
                }}
                className={cn(
                    "h-10 w-10 rounded-xl backdrop-blur-xl border transition-all duration-300 active:scale-90 hover:scale-110 shadow-sm",
                    active
                        ? "text-red-500 border-red-500/50 bg-red-500/10 shadow-[0_0_20px_-5px_rgba(239,68,68,0.5)]"
                        : "bg-white/40 text-zinc-700 border-black/10 hover:bg-red-500/10 hover:text-red-500 hover:border-red-500/30 hover:shadow-[0_0_20px_-5px_rgba(239,68,68,0.3)]"
                )}
            >
                <Heart className={cn("h-5 w-5 transition-transform duration-300 group-hover:scale-110", active && "fill-current")} />
            </Button>
        )
    }

    if (variant === 'compare') {
        const active = isMounted && isComparing(property.id)
        return (
            <button
                onClick={(e) => {
                    e.preventDefault()
                    if (!active) {
                        recordUserAffinity({
                            propertyType: property.property_type,
                            listingType: property.listing_type,
                            location: property.location,
                            price: property.price,
                        }, 2)
                    }
                    toggleCompare(property)
                }}
                className={cn(
                    "h-10 w-10 rounded-xl border transition-all duration-300 active:scale-90 hover:scale-110 shadow-sm flex items-center justify-center",
                    active
                        ? "bg-blue-600 border-blue-600 text-white shadow-blue-600/20"
                        : "border-black/10 bg-white text-zinc-500 hover:text-zinc-700 hover:bg-black/5 hover:border-black/20"
                )}
                title="Comparar"
            >
                <Scale className="h-5 w-5 transition-transform duration-300" />
            </button>
        )
    }

    return null
}
