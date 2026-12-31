'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase-client'
import { SecondaryNavbar } from '@/components/layout/SecondaryNavbar'
import { Footer } from '@/components/layout/Footer'
import { getSiteSettings } from '@/lib/settings'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
    MapPin, BedDouble, Bath, Square, ChevronLeft, ChevronRight,
    Share2, Heart, MessageSquare, Phone, User,
    Building2, Calendar, ShieldCheck, BadgeCheck, Zap, Crown,
    ArrowRight, Loader2, X, Maximize2
} from 'lucide-react'
import { IconWhatsApp } from '@/components/ui/SocialIcons'
import { toast } from 'sonner'
import Link from 'next/link'
import { trackPropertyView, trackPropertyInteraction, recordUserAffinity } from '@/lib/analytics'
import { PropertyDetailSkeleton } from '@/components/admin/AdminSkeletons'
import { cn } from '@/lib/utils'
import { motion, AnimatePresence } from 'framer-motion'
import { PlusvaliaBadge } from '@/components/inegi/PlusvaliaBadge'
import { ServiciosCercanos } from '@/components/inegi/ServiciosCercanos'
import { useSearch } from '@/providers/SearchProvider'
import { useInteractions } from '@/providers/InteractionsProvider'
import { WhatsAppLeadModal, type WhatsAppLeadTarget } from '@/components/marketing/WhatsAppLeadModal'
import { isPaidVerifiedAgent } from '@/lib/anti-abuse'
import { fetchPublicAgentById } from '@/lib/public-agents'

export default function PropertyDetailPage() {
    const { id } = useParams()
    const router = useRouter()
    const { setFilters } = useSearch()
    const [property, setProperty] = useState<any>(null)
    const [leadTarget, setLeadTarget] = useState<WhatsAppLeadTarget | null>(null)
    const [loading, setLoading] = useState(true)
    const [contactConfig, setContactConfig] = useState<any>(null)
    const supabase = createClient()

    useEffect(() => {
        async function fetchData() {
            try {
                // Fetch site settings for navbar
                const settings = await getSiteSettings('contact_config')
                setContactConfig(settings)

                // Fetch property (agente se consulta desde la vista pública segura)
                const { data, error } = await supabase
                    .from('properties')
                    .select('*')
                    .eq('id', id)
                    .single()

                if (error) throw error
                const agentData = data?.agent_id
                    ? await fetchPublicAgentById(supabase, data.agent_id)
                    : null
                setProperty({ ...data, agent: agentData })

                // Track property view & user affinity (gated by cookie consent)
                if (data) {
                    if (data.agent_id) {
                        trackPropertyView(data.id, data.agent_id)
                    }
                    recordUserAffinity({
                        propertyType: data.property_type,
                        listingType: data.listing_type,
                        location: data.location,
                        price: data.price,
                    }, 1)
                }
            } catch (error: any) {
                console.error('Error:', error)
                toast.error('No se pudo encontrar la propiedad')
                router.push('/propiedades')
            } finally {
                setLoading(false)
            }
        }
        fetchData()
    }, [id])

    const [activeImage, setActiveImage] = useState<string | null>(null)
    const [isLightboxOpen, setIsLightboxOpen] = useState(false)
    const [currentImageIndex, setCurrentImageIndex] = useState(0)
    const { isFavorite, toggleFavorite } = useInteractions()
    const isLiked = property?.id ? isFavorite(property.id) : false

    const copyUrlToClipboard = async (url: string) => {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(url)
            return
        }
        const textarea = document.createElement('textarea')
        textarea.value = url
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
    }

    const handleShare = async () => {
        if (!property) return
        const shareUrl = window.location.href
        const shareText = property.description
            ? `${property.description.slice(0, 100)}${property.description.length > 100 ? '...' : ''}`
            : `${property.title} en Garza Casas`

        try {
            if (typeof navigator.share === 'function') {
                await navigator.share({
                    title: property.title,
                    text: shareText,
                    url: shareUrl,
                })
                trackPropertyInteraction(property.id, property.agent_id, 'share')
                return
            }
        } catch (error: any) {
            // Si el usuario cerró el diálogo nativo, no hacer fallback
            if (error?.name === 'AbortError') return
        }

        try {
            await copyUrlToClipboard(shareUrl)
            toast.success('Enlace copiado al portapapeles')
            trackPropertyInteraction(property.id, property.agent_id, 'share', { method: 'copy_clipboard' })
        } catch {
            toast.error('No se pudo copiar el enlace')
        }
    }

    const handleLike = () => {
        if (!property?.id) return
        const nextLiked = !isLiked
        toggleFavorite(property.id)

        if (nextLiked) {
            toast.success('Agregado a favoritos', {
                icon: <Heart className="h-4 w-4 text-red-500 fill-red-500" />
            })
            if (property.agent_id) {
                trackPropertyInteraction(property.id, property.agent_id, 'favorite')
            }
            recordUserAffinity({
                propertyType: property.property_type,
                listingType: property.listing_type,
                location: property.location,
                price: property.price,
            }, 3)
        } else {
            toast('Eliminado de favoritos')
        }
    }

    useEffect(() => {
        if (property?.main_image_url) {
            setActiveImage(property.main_image_url)
        }
    }, [property])

    // Keyboard navigation for Lightbox
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!isLightboxOpen) return
            if (e.key === 'Escape') setIsLightboxOpen(false)
            if (e.key === 'ArrowRight') nextImage()
            if (e.key === 'ArrowLeft') prevImage()
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [isLightboxOpen, currentImageIndex])

    if (loading) {
        return <PropertyDetailSkeleton />
    }

    if (!property) return null

    const allImages = [
        property.main_image_url,
        ...(Array.isArray(property.images) ? property.images : [])
    ].filter(Boolean)

    const openLightbox = (index: number) => {
        setCurrentImageIndex(index >= 0 ? index : 0)
        setIsLightboxOpen(true)
    }

    const closeLightbox = () => {
        if (allImages[currentImageIndex]) {
            setActiveImage(allImages[currentImageIndex])
        }
        setIsLightboxOpen(false)
    }

    const nextImage = () => {
        setCurrentImageIndex((prev) => (prev + 1) % allImages.length)
    }

    const prevImage = () => {
        setCurrentImageIndex((prev) => (prev - 1 + allImages.length) % allImages.length)
    }

    const handleNextMainImage = (e: React.MouseEvent) => {
        e.stopPropagation()
        if (allImages.length <= 1) return
        const currentIndex = Math.max(0, allImages.indexOf(activeImage || ''))
        const nextIdx = (currentIndex + 1) % allImages.length
        setActiveImage(allImages[nextIdx])
    }

    const handlePrevMainImage = (e: React.MouseEvent) => {
        e.stopPropagation()
        if (allImages.length <= 1) return
        const currentIndex = Math.max(0, allImages.indexOf(activeImage || ''))
        const prevIdx = (currentIndex - 1 + allImages.length) % allImages.length
        setActiveImage(allImages[prevIdx])
    }

    const features = property.features as any || {}
    const agent = property.agent as any || {}
    const waNumber = (agent?.whatsapp || agent?.phone || '').replace(/\D/g, '')
    const priceLabel = property.price
        ? `$${Number(property.price).toLocaleString()} ${property.listing_type === 'Renta' ? 'MXN/mes' : 'MXN'}`
        : 'Precio a consultar'
    const propertyUrl = typeof window !== 'undefined'
        ? `${window.location.origin}/propiedades/${property.id}`
        : `https://garzacasas.com/propiedades/${property.id}`
    const waMessage = encodeURIComponent(
        `Hola, me interesa esta propiedad en Garza Casas:\n\n🏠 *${property.title}*\n📍 ${property.location}\n💰 ${priceLabel}\n🔗 ${propertyUrl}`
    )

    const handleSimilarSearch = () => {
        const city = property.location?.split(',')[0]?.trim() || ''
        setFilters({
            location: city,
            type: property.property_type || '',
            listing_type: property.listing_type === 'Renta' ? 'Renta' : 'Venta',
            priceRange: '',
            minPrice: undefined,
            maxPrice: undefined,
            beds: undefined,
            baths: undefined,
            amenities: []
        })
        router.push('/propiedades')
    }

    return (
        <div className="min-h-screen bg-zinc-50 font-sans">
            <SecondaryNavbar contactConfig={contactConfig} />

            <main className="pt-32 pb-20 lg:pb-32">
                <div className="container mx-auto px-4 md:px-6">
                    {/* Breadcrumbs & Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-4 mb-10 pt-4">
                        <Button
                            variant="ghost"
                            onClick={() => router.back()}
                            className="text-zinc-600 hover:text-blue-600 pl-0 font-bold group"
                        >
                            <ChevronLeft className="h-4 w-4 mr-2 transition-transform group-hover:-translate-x-1" />
                            Volver al catálogo
                        </Button>
                        <div className="flex items-center gap-3">
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={handleShare}
                                aria-label="Compartir propiedad"
                                className="rounded-full border-zinc-200 text-zinc-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition-all shadow-sm active:scale-95"
                                title="Compartir"
                            >
                                <Share2 className="h-4 w-4" />
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={handleLike}
                                aria-label={isLiked ? "Quitar de favoritos" : "Guardar en favoritos"}
                                className={cn(
                                    "rounded-full border-zinc-200 transition-all shadow-sm active:scale-95",
                                    isLiked
                                        ? "bg-red-50 text-red-500 border-red-200 hover:bg-red-100 hover:text-red-600 hover:border-red-300"
                                        : "text-zinc-600 hover:bg-red-50 hover:text-red-500 hover:border-red-200"
                                )}
                                title={isLiked ? "Quitar de favoritos" : "Guardar en favoritos"}
                            >
                                <Heart className={cn("h-4 w-4 transition-all", isLiked && "fill-current scale-110")} />
                            </Button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
                        {/* LEFT COLUMN: Media & Info */}
                        <div className="lg:col-span-2 space-y-10">
                            {/* Main Gallery */}
                            <div className="space-y-4">
                                <motion.div
                                    layoutId="main-image"
                                    onClick={() => openLightbox(Math.max(0, allImages.indexOf(activeImage || '')))}
                                    className="relative aspect-[16/9] w-full rounded-[2.5rem] md:rounded-[3.5rem] overflow-hidden shadow-2xl bg-zinc-200 group cursor-zoom-in"
                                >
                                    <img
                                        src={activeImage || "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=1200"}
                                        alt={property.title}
                                        className="h-full w-full object-cover transition-transform duration-1000 group-hover:scale-105"
                                    />
                                    <div className="absolute inset-0 bg-black/10 group-hover:bg-transparent transition-colors pointer-events-none" />

                                    {/* Badges */}
                                    <div className="absolute top-6 left-6 md:top-8 md:left-8 flex flex-col gap-3 pointer-events-none z-10">
                                        <Badge className="bg-white/90 backdrop-blur-xl text-zinc-900 border-none rounded-full px-5 py-2 font-black text-[10px] uppercase tracking-[0.2em] shadow-2xl">
                                            {property.property_type}
                                        </Badge>
                                        {property.priority_tier >= 2 && (
                                            <Badge className="bg-blue-600 text-white border-none rounded-full px-5 py-2 flex items-center gap-2 font-black shadow-2xl text-[10px] tracking-[0.2em]">
                                                <Zap className="h-3 w-3 fill-white animate-pulse" />
                                                PROPIEDAD DESTACADA
                                            </Badge>
                                        )}
                                    </div>

                                    {/* Botón de Zoom / Pantalla completa */}
                                    <div className="absolute top-6 right-6 md:top-8 md:right-8 z-20 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                openLightbox(Math.max(0, allImages.indexOf(activeImage || '')))
                                            }}
                                            className="bg-black/60 hover:bg-black/80 backdrop-blur-xl text-white px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-2 text-xs font-bold tracking-wider cursor-pointer transition-all active:scale-95"
                                        >
                                            <Maximize2 className="h-4 w-4" />
                                            <span>AMPLIAR</span>
                                        </button>
                                    </div>

                                    {/* Flechas de navegación prev/next */}
                                    {allImages.length > 1 && (
                                        <>
                                            <button
                                                type="button"
                                                aria-label="Foto anterior"
                                                onClick={handlePrevMainImage}
                                                className="absolute left-4 md:left-6 top-1/2 -translate-y-1/2 z-20 bg-white/95 hover:bg-white text-zinc-900 p-3 md:p-3.5 rounded-full shadow-2xl transition-all duration-200 hover:scale-110 active:scale-95 cursor-pointer opacity-90 group-hover:opacity-100"
                                            >
                                                <ChevronLeft className="h-6 w-6 text-zinc-900" />
                                            </button>

                                            <button
                                                type="button"
                                                aria-label="Siguiente foto"
                                                onClick={handleNextMainImage}
                                                className="absolute right-4 md:right-6 top-1/2 -translate-y-1/2 z-20 bg-white/95 hover:bg-white text-zinc-900 p-3 md:p-3.5 rounded-full shadow-2xl transition-all duration-200 hover:scale-110 active:scale-95 cursor-pointer opacity-90 group-hover:opacity-100"
                                            >
                                                <ChevronRight className="h-6 w-6 text-zinc-900" />
                                            </button>

                                            {/* Contador de fotos */}
                                            <div className="absolute bottom-6 right-6 md:bottom-8 md:right-8 z-10 bg-black/60 backdrop-blur-md text-white px-4 py-1.5 rounded-full text-xs font-black tracking-widest pointer-events-none shadow-xl">
                                                {Math.max(0, allImages.indexOf(activeImage || '')) + 1} / {allImages.length}
                                            </div>
                                        </>
                                    )}
                                </motion.div>

                                {/* Thumbnails */}
                                {allImages.length > 1 && (
                                    <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide px-2">
                                        {allImages.map((img, idx) => (
                                            <button
                                                key={idx}
                                                onClick={() => setActiveImage(img)}
                                                className={cn(
                                                    "relative h-20 w-32 shrink-0 rounded-2xl overflow-hidden border-2 transition-all duration-300 transform active:scale-95 shadow-md",
                                                    activeImage === img ? "border-blue-600 ring-4 ring-blue-600/10 scale-105" : "border-transparent hover:border-zinc-300 opacity-70 hover:opacity-100"
                                                )}
                                            >
                                                <img src={img} alt={`${property.title} ${idx + 1}`} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                                                <div className="absolute inset-0 bg-black/10" />
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Title & Basics */}
                            <div className="space-y-6">
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2 text-blue-600 text-xs font-bold uppercase tracking-widest">
                                        <MapPin className="h-4 w-4" />
                                        {property.location}
                                    </div>
                                    <h1 className="text-4xl md:text-5xl font-black text-zinc-900 tracking-tight leading-tight">
                                        {property.title}
                                    </h1>
                                </div>

                                <div className="flex flex-wrap items-baseline gap-4 py-6 border-y border-zinc-200/60">
                                    <span className="text-4xl md:text-5xl font-light text-zinc-900">
                                        {property.price ? `$${property.price.toLocaleString()}` : 'Precio no disponible'}
                                    </span>
                                    <span className="text-zinc-500 font-medium">
                                        {property.listing_type === 'Renta' ? 'MXN / mes' : 'MXN'}
                                    </span>
                                    {property.listing_type === 'Renta' && (
                                        <span className="text-sm font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full uppercase tracking-widest">
                                            Precio de Renta
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Features Grid */}
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                {[
                                    { icon: BedDouble, label: Number(property.features?.beds || 3) === 1 ? 'Habitación' : 'Habitaciones', val: property.features?.beds || 3 },
                                    { icon: Bath, label: 'Baños', val: features.baths || 2 },
                                    { icon: Square, label: 'M² Totales', val: features.sqft || 250 },
                                    { icon: Calendar, label: 'Año', val: features.year || 2024 },
                                ].map((item, i) => (
                                    <div key={i} className="bg-white p-6 rounded-[2rem] border border-zinc-100 flex flex-col items-center gap-2 shadow-sm">
                                        <item.icon className="h-6 w-6 text-blue-500 mb-1" />
                                        <span className="text-2xl font-bold text-zinc-900">{item.val}</span>
                                        <span className="text-[10px] uppercase tracking-widest font-bold text-zinc-400">{item.label}</span>
                                    </div>
                                ))}
                            </div>

                            {/* Description */}
                            <div className="bg-white p-8 md:p-10 rounded-[2.5rem] md:rounded-[3rem] border border-zinc-100 shadow-sm space-y-6">
                                <h2 className="text-2xl font-bold text-zinc-900">Descripción</h2>
                                <p className="text-zinc-600 leading-relaxed text-sm md:text-lg whitespace-pre-line">
                                    {property.description}
                                </p>
                            </div>

                            {/* INEGI Premium Insights */}
                            <div className="space-y-8">
                                <div className="flex items-center gap-3">
                                    <Badge className="bg-blue-600 text-white rounded-full px-4 py-1 uppercase tracking-widest text-[10px] font-bold">
                                        Inteligencia de Zona
                                    </Badge>
                                    <h2 className="text-2xl font-bold text-zinc-900 leading-none">Datos Oficiales INEGI</h2>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    <PlusvaliaBadge
                                        municipio={property.location?.split(',')[0]?.trim() || 'Nacional'}
                                        estado={property.location?.split(',')[1]?.trim()}
                                        clave={property.municipio_clave}
                                        tipo={property.property_type?.toLowerCase().includes('depto') ? 'departamento' : property.property_type?.toLowerCase().includes('terreno') ? 'terreno' : property.property_type?.toLowerCase().includes('local') ? 'local' : 'casa'}
                                        lat={property.latitude}
                                        lng={property.longitude}
                                    />
                                    {(property.latitude && property.longitude) ? (
                                        <ServiciosCercanos
                                            lat={property.latitude}
                                            lng={property.longitude}
                                        />
                                    ) : (
                                        <div className="p-6 bg-zinc-100 rounded-[2rem] border border-dashed border-zinc-300 flex flex-col items-center justify-center text-center opacity-60">
                                            <MapPin className="h-8 w-8 text-zinc-400 mb-2" />
                                            <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Ubicación no georreferenciada</p>
                                            <p className="text-[10px] text-zinc-400 mt-1">Registra las coordenadas para activar el análisis de servicios.</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* RIGHT COLUMN: Contact & Safety */}
                        <div className="space-y-8 lg:sticky lg:top-28 lg:self-start">
                            {/* Agent Card */}
                            <Card className="rounded-[2rem] sm:rounded-[3rem] border-zinc-200 shadow-xl overflow-hidden bg-white">
                                <CardHeader className="bg-gradient-to-r from-[#0b3a7b] to-blue-700 text-white p-6 sm:p-8">
                                    <CardTitle className="text-xl font-black tracking-tight">Contactar al Agente</CardTitle>
                                    <CardDescription className="text-blue-100/90 font-medium">Atención personalizada inmediata</CardDescription>
                                </CardHeader>
                                <CardContent className="p-6 sm:p-8 space-y-8">
                                    {/* Agent Profile Info */}
                                    <div className="flex items-center gap-4">
                                        <div className="relative h-20 w-20 rounded-2xl overflow-hidden bg-white border border-zinc-200 ring-2 ring-zinc-100 shadow-md shadow-zinc-900/10 shrink-0">
                                            {agent?.avatar_url ? (
                                                <img src={agent.avatar_url} alt={agent.full_name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                                            ) : (
                                                <div className="h-full w-full flex items-center justify-center">
                                                    <User className="h-10 w-10 text-zinc-300" />
                                                </div>
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-lg font-bold text-zinc-900 truncate inline-flex items-center gap-1.5 max-w-full">
                                                <span className="truncate">{agent?.full_name || 'Consultor Inmobiliario'}</span>
                                                {isPaidVerifiedAgent(agent) && (
                                                    <BadgeCheck className="h-4 w-4 text-[#1883FF] fill-[#1883FF]/15 shrink-0" />
                                                )}
                                            </h3>
                                            <div className="flex items-center gap-1.5 text-zinc-500 text-sm">
                                                <Building2 className="h-3.5 w-3.5" />
                                                <span className="truncate">{agent?.company_name || 'Independiente'}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {agent?.bio && (
                                        <p className="text-zinc-500 text-sm italic line-clamp-3">
                                            "{agent.bio}"
                                        </p>
                                    )}

                                    {/* Action Buttons */}
                                    <div className="space-y-3 pt-4">
                                        {waNumber && (
                                            <Button
                                                type="button"
                                                onClick={() => setLeadTarget({
                                                    propertyId: property.id,
                                                    agentId: property.agent_id,
                                                    propertyTitle: property.title,
                                                    propertyLocation: property.location,
                                                    priceLabel,
                                                    propertyUrl,
                                                    waNumber,
                                                    source: 'detail'
                                                })}
                                                className="w-full h-14 bg-green-600 hover:bg-green-700 text-white rounded-2xl font-bold shadow-lg shadow-green-600/20"
                                            >
                                                <IconWhatsApp className="mr-2 h-7 w-7" />
                                                WhatsApp
                                            </Button>
                                        )}
                                        {agent?.phone && (
                                            <Button
                                                asChild
                                                variant="outline"
                                                className="w-full h-14 border-zinc-200 text-zinc-700 rounded-2xl font-bold hover:bg-zinc-50"
                                            >
                                                <a
                                                    href={`tel:${agent.phone}`}
                                                    onClick={() => trackPropertyInteraction(property.id, property.agent_id, 'phone_click')}
                                                >
                                                    <Phone className="mr-2 h-7 w-7" />
                                                    Llamar ahora
                                                </a>
                                            </Button>
                                        )}
                                    </div>

                                    {/* Verification Badge (solo planes de paga activos) */}
                                    {isPaidVerifiedAgent(agent) && (
                                        <div className="bg-blue-50 rounded-2xl p-4 flex gap-3">
                                            <ShieldCheck className="h-6 w-6 text-blue-600 shrink-0" />
                                            <div className="text-xs text-blue-900/70">
                                                <p className="font-bold text-blue-900 mb-0.5">Agente Verificado</p>
                                                <p>Este profesional cumple con los estándares de calidad de Garza Casas.</p>
                                            </div>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>

                            {/* Mini CTA Sidebar */}
                            <div className="p-6 sm:p-8 rounded-[2rem] sm:rounded-[3rem] bg-gradient-to-br from-blue-600 to-indigo-700 text-white space-y-4 shadow-xl shadow-blue-600/20">
                                <h4 className="text-xl font-bold">¿Buscas algo similar?</h4>
                                <p className="text-blue-100 text-sm leading-relaxed">
                                    Nuestra IA puede buscar propiedades similares en tiempo real según tus preferencias.
                                </p>
                                <Button
                                    onClick={handleSimilarSearch}
                                    className="group w-full h-12 bg-white text-blue-700 hover:bg-blue-50 hover:text-blue-800 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 rounded-2xl font-bold shadow-sm"
                                >
                                    Activar búsqueda IA
                                    <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Mobile Floating Contact Bar */}
            <div className="fixed bottom-0 left-0 right-0 z-50 lg:hidden bg-white/80 backdrop-blur-xl border-t border-zinc-200 p-4 shadow-2xl animate-in slide-in-from-bottom duration-500">
                <div className="flex items-center justify-between gap-4 max-w-md mx-auto">
                    <div className="flex flex-col">
                        <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Precio</span>
                        <span className="text-xl font-black text-zinc-900">{property.price ? `$${property.price.toLocaleString()}` : 'Consultar'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        {agent?.phone && (
                            <Button
                                asChild
                                variant="outline"
                                size="icon"
                                className="h-12 w-12 rounded-xl border-zinc-200 text-zinc-700"
                            >
                                <a
                                    href={`tel:${agent.phone}`}
                                    onClick={() => trackPropertyInteraction(property.id, property.agent_id, 'phone_click')}
                                >
                                    <Phone className="h-7 w-7" />
                                </a>
                            </Button>
                        )}
                        {waNumber && (
                            <Button
                                type="button"
                                onClick={() => setLeadTarget({
                                    propertyId: property.id,
                                    agentId: property.agent_id,
                                    propertyTitle: property.title,
                                    propertyLocation: property.location,
                                    priceLabel,
                                    propertyUrl,
                                    waNumber,
                                    source: 'mobile_bar'
                                })}
                                className="h-12 px-6 bg-green-600 hover:bg-green-700 text-white rounded-xl font-bold shadow-lg shadow-green-600/20"
                            >
                                <IconWhatsApp className="mr-2 h-7 w-7" />
                                Contactar
                            </Button>
                        )}
                    </div>
                </div>
            </div>

            {/* Lightbox Overlay */}
            <AnimatePresence>
                {isLightboxOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] bg-zinc-950/98 backdrop-blur-2xl flex flex-col items-center justify-center p-4 md:p-10 select-none"
                    >
                        {/* Close Button */}
                        <button
                            onClick={closeLightbox}
                            className="absolute top-6 right-6 z-[110] bg-white/10 hover:bg-white/20 text-white p-4 rounded-full transition-all active:scale-95 cursor-pointer"
                        >
                            <X className="h-8 w-8" />
                        </button>

                        {/* Image Counter */}
                        <div className="absolute top-8 left-1/2 -translate-x-1/2 z-[110] bg-white/10 px-6 py-2 rounded-full backdrop-blur-md">
                            <span className="text-white font-black tracking-widest text-xs">
                                {currentImageIndex + 1} / {allImages.length}
                            </span>
                        </div>

                        {/* Navigation Buttons */}
                        <button
                            onClick={prevImage}
                            className="absolute left-4 md:left-10 z-[110] bg-white/10 hover:bg-white/20 text-white p-4 rounded-full transition-all active:scale-95 disabled:opacity-30"
                        >
                            <ChevronLeft className="h-8 w-8" />
                        </button>
                        <button
                            onClick={nextImage}
                            className="absolute right-4 md:right-10 z-[110] bg-white/10 hover:bg-white/20 text-white p-4 rounded-full transition-all active:scale-95 disabled:opacity-30"
                        >
                            <ChevronRight className="h-8 w-8" />
                        </button>

                        {/* Main Image Container */}
                        <div className="relative w-full h-full flex items-center justify-center px-4 md:px-20 overflow-hidden">
                            <AnimatePresence mode="wait">
                                <motion.img
                                    key={currentImageIndex}
                                    src={allImages[currentImageIndex]}
                                    initial={{ opacity: 0, scale: 0.9, x: 20 }}
                                    animate={{ opacity: 1, scale: 1, x: 0 }}
                                    exit={{ opacity: 0, scale: 0.95, x: -20 }}
                                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                                    className="max-h-[85vh] max-w-full object-contain rounded-3xl md:rounded-[3rem] shadow-2xl"
                                />
                            </AnimatePresence>
                        </div>

                        {/* Thumbnail Strip in Lightbox */}
                        <div className="absolute bottom-10 left-0 right-0 z-[110] flex justify-center gap-2 md:gap-4 px-4 overflow-x-auto py-4 scrollbar-hide">
                            {allImages.map((img, idx) => (
                                <button
                                    key={idx}
                                    onClick={() => setCurrentImageIndex(idx)}
                                    className={cn(
                                        "relative h-14 md:h-20 w-20 md:w-32 shrink-0 rounded-xl md:rounded-2xl overflow-hidden border-2 transition-all duration-300",
                                        currentImageIndex === idx ? "border-white scale-110 shadow-xl ring-4 ring-white/20" : "border-transparent opacity-40 hover:opacity-100"
                                    )}
                                >
                                    <img src={img} className="h-full w-full object-cover" />
                                </button>
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <WhatsAppLeadModal target={leadTarget} onClose={() => setLeadTarget(null)} />

            <div className="pb-24 lg:pb-0">
                <Footer contactConfig={contactConfig} />
            </div>
        </div>
    )
}

function Card({ children, className }: { children: React.ReactNode, className?: string }) {
    return <div className={className}>{children}</div>
}
function CardHeader({ children, className }: { children: React.ReactNode, className?: string }) {
    return <div className={className}>{children}</div>
}
function CardTitle({ children, className }: { children: React.ReactNode, className?: string }) {
    return <h2 className={className}>{children}</h2>
}
function CardDescription({ children, className }: { children: React.ReactNode, className?: string }) {
    return <p className={className}>{children}</p>
}
function CardContent({ children, className }: { children: React.ReactNode, className?: string }) {
    return <div className={className}>{children}</div>
}
