'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { StatusModal } from '@/components/ui/StatusModal'
import {
    Building,
    Search,
    Eye,
    ShieldAlert,
    ShieldCheck,
    MessageSquare,
    Edit,
    ChevronLeft,
    ChevronRight,
    Loader2,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn, formatPrice } from '@/lib/utils'

export interface AdminGlobalProperty {
    id: string
    title: string | null
    price: number | null
    location: string | null
    status: string | null
    moderation_status?: string | null
    moderation_reason?: string | null
    moderation_ticket_id?: string | null
    main_image_url: string | null
    images: string[] | null
    agent_id: string | null
    created_at: string
    profiles?: {
        full_name: string | null
        email: string | null
    } | null
}

interface AllPropertiesClientProps {
    initialProperties: AdminGlobalProperty[]
    currentAdminId: string
}

const PAGE_SIZE = 12

export function AllPropertiesClient({ initialProperties, currentAdminId }: AllPropertiesClientProps) {
    const [properties, setProperties] = useState<AdminGlobalProperty[]>(initialProperties)
    const [searchTerm, setSearchTerm] = useState('')
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'blocked' | 'draft' | 'sold'>('all')
    const [currentPage, setCurrentPage] = useState(1)

    // Modal de bloqueo con motivo obligatorio
    const [blockTarget, setBlockTarget] = useState<AdminGlobalProperty | null>(null)
    const [blockReason, setBlockReason] = useState('')
    const [submitting, setSubmitting] = useState(false)

    // Modal de rehabilitación
    const [approveTarget, setApproveTarget] = useState<AdminGlobalProperty | null>(null)

    const filtered = useMemo(() => {
        const q = searchTerm.trim().toLowerCase()
        return properties.filter((p) => {
            const isBlocked = p.moderation_status === 'blocked'
            if (statusFilter === 'blocked' && !isBlocked) return false
            if (statusFilter === 'active' && (p.status !== 'active' || isBlocked)) return false
            if (statusFilter === 'draft' && (p.status !== 'draft' || isBlocked)) return false
            if (statusFilter === 'sold' && p.status !== 'sold') return false

            if (!q) return true
            return (
                (p.title || '').toLowerCase().includes(q) ||
                (p.location || '').toLowerCase().includes(q) ||
                (p.profiles?.full_name || '').toLowerCase().includes(q)
            )
        })
    }, [properties, searchTerm, statusFilter])

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
    const safePage = Math.min(currentPage, totalPages)
    const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

    const handleBlockConfirm = async () => {
        if (!blockTarget) return
        const trimmed = blockReason.trim()
        if (trimmed.length < 5) {
            toast.error('Escribe el motivo del bloqueo (mínimo 5 caracteres).')
            return
        }

        setSubmitting(true)
        try {
            const res = await fetch(`/api/admin/properties/${blockTarget.id}/moderate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'block', reason: trimmed }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || 'No se pudo inhabilitar la propiedad.')

            setProperties((prev) =>
                prev.map((item) =>
                    item.id === blockTarget.id
                        ? {
                              ...item,
                              status: 'draft',
                              moderation_status: 'blocked',
                              moderation_reason: trimmed,
                              moderation_ticket_id: data.moderation_ticket_id || item.moderation_ticket_id,
                          }
                        : item
                )
            )
            toast.success('Propiedad inhabilitada, ticket creado y agente notificado.')
            setBlockTarget(null)
            setBlockReason('')
        } catch (err: any) {
            toast.error(err?.message || 'Error al inhabilitar la propiedad')
        } finally {
            setSubmitting(false)
        }
    }

    const handleApproveConfirm = async () => {
        if (!approveTarget) return
        setSubmitting(true)
        try {
            const res = await fetch(`/api/admin/properties/${approveTarget.id}/moderate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'approve' }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || 'No se pudo rehabilitar la propiedad.')

            setProperties((prev) =>
                prev.map((item) =>
                    item.id === approveTarget.id
                        ? {
                              ...item,
                              status: 'active',
                              moderation_status: 'approved',
                              moderation_reason: null,
                          }
                        : item
                )
            )
            toast.success('Propiedad rehabilitada y visible nuevamente en el catálogo.')
            setApproveTarget(null)
        } catch (err: any) {
            toast.error(err?.message || 'Error al rehabilitar la propiedad')
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="p-4 lg:p-8 space-y-6 lg:space-y-8">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl lg:text-3xl font-black text-zinc-900">Todas las Propiedades</h1>
                    <p className="text-zinc-500 mt-1 text-sm">
                        {filtered.length} de {properties.length} propiedades en la plataforma
                    </p>
                </div>
            </div>

            {/* Search & Status Filters */}
            <Card className="border-zinc-200">
                <CardContent className="pt-6 space-y-4">
                    <div className="relative">
                        <Search className="absolute left-3 top-3 h-4 w-4 text-zinc-400" />
                        <Input
                            value={searchTerm}
                            onChange={(e) => {
                                setSearchTerm(e.target.value)
                                setCurrentPage(1)
                            }}
                            placeholder="Buscar por título, ubicación o agente..."
                            className="pl-10 bg-zinc-50 border-zinc-200"
                        />
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {(
                            [
                                { id: 'all', label: 'Todas' },
                                { id: 'active', label: 'Activas' },
                                { id: 'blocked', label: 'Bloqueadas' },
                                { id: 'draft', label: 'Borradores' },
                                { id: 'sold', label: 'Vendidas' },
                            ] as const
                        ).map((tab) => (
                            <Button
                                key={tab.id}
                                type="button"
                                size="sm"
                                variant={statusFilter === tab.id ? 'default' : 'outline'}
                                onClick={() => {
                                    setStatusFilter(tab.id)
                                    setCurrentPage(1)
                                }}
                                className={cn(
                                    'rounded-xl text-xs font-bold',
                                    statusFilter === tab.id && 'bg-blue-600 hover:bg-blue-700 text-white'
                                )}
                            >
                                {tab.label}
                            </Button>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* Properties Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {paginated.length === 0 ? (
                    <Card className="border-zinc-200 col-span-full">
                        <CardContent className="text-center py-12">
                            <Building className="h-16 w-16 text-zinc-300 mx-auto mb-4" />
                            <h3 className="text-lg font-bold text-zinc-700 mb-2">Sin propiedades</h3>
                            <p className="text-zinc-500 text-sm">
                                No hay propiedades que coincidan con el filtro actual.
                            </p>
                        </CardContent>
                    </Card>
                ) : (
                    paginated.map((property) => {
                        const cover = property.main_image_url || property.images?.[0] || null
                        const isBlocked = property.moderation_status === 'blocked'
                        const isOwn = property.agent_id === currentAdminId

                        return (
                            <Card key={property.id} className="border-zinc-200 hover:shadow-lg transition-shadow flex flex-col">
                                <CardHeader className="pb-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <CardTitle className="text-base text-zinc-900 line-clamp-2">
                                            {property.title || 'Sin título'}
                                        </CardTitle>
                                        <Badge
                                            className={cn(
                                                'shrink-0 border-0 text-[10px] font-bold uppercase',
                                                isBlocked
                                                    ? 'bg-red-100 text-red-700'
                                                    : property.status === 'active'
                                                      ? 'bg-emerald-100 text-emerald-700'
                                                      : property.status === 'sold'
                                                        ? 'bg-amber-100 text-amber-700'
                                                        : 'bg-zinc-100 text-zinc-700'
                                            )}
                                        >
                                            {isBlocked
                                                ? 'Bloqueada'
                                                : property.status === 'active'
                                                  ? 'Activa'
                                                  : property.status === 'sold'
                                                    ? 'Vendida'
                                                    : 'Borrador'}
                                        </Badge>
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-4 flex-1 flex flex-col justify-between">
                                    <div className="space-y-4">
                                        <div className="aspect-video bg-zinc-100 rounded-lg overflow-hidden">
                                            {cover ? (
                                                <img
                                                    src={cover}
                                                    alt={property.title || 'Propiedad'}
                                                    loading="lazy"
                                                    decoding="async"
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center">
                                                    <Building className="h-12 w-12 text-zinc-300" />
                                                </div>
                                            )}
                                        </div>

                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-sm text-zinc-600">Precio</span>
                                                <span className="text-lg font-bold text-zinc-900">
                                                    {property.price ? formatPrice(property.price) : 'N/A'}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-sm text-zinc-600">Agente</span>
                                                <span className="text-sm font-medium text-zinc-900 truncate">
                                                    {property.profiles?.full_name || 'Sin asignar'}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-sm text-zinc-600 shrink-0">Ubicación</span>
                                                <span className="text-sm text-zinc-700 truncate">
                                                    {property.location || 'N/A'}
                                                </span>
                                            </div>
                                        </div>

                                        {isBlocked && property.moderation_reason && (
                                            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-xs text-red-800">
                                                <p className="font-bold mb-0.5">Motivo de bloqueo:</p>
                                                <p className="line-clamp-2">{property.moderation_reason}</p>
                                            </div>
                                        )}
                                    </div>

                                    {/* Actions */}
                                    <div className="flex flex-wrap gap-2 pt-2">
                                        <Button asChild variant="outline" size="sm" className="flex-1 gap-1.5">
                                            <Link href={`/propiedades/${property.id}`} target="_blank" rel="noopener noreferrer">
                                                <Eye className="h-4 w-4" />
                                                Ver
                                            </Link>
                                        </Button>

                                        {isOwn && !isBlocked && (
                                            <Button asChild variant="outline" size="sm" className="flex-1 gap-1.5">
                                                <Link href="/admin/my-properties">
                                                    <Edit className="h-4 w-4" />
                                                    Gestionar
                                                </Link>
                                            </Button>
                                        )}

                                        {!isOwn && !isBlocked && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setBlockTarget(property)
                                                    setBlockReason('')
                                                }}
                                                className="flex-1 gap-1.5 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                                            >
                                                <ShieldAlert className="h-4 w-4" />
                                                Inhabilitar
                                            </Button>
                                        )}

                                        {isBlocked && (
                                            <>
                                                <Button asChild variant="outline" size="sm" className="gap-1.5">
                                                    <Link href="/admin/support">
                                                        <MessageSquare className="h-4 w-4" />
                                                        Ticket
                                                    </Link>
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    onClick={() => setApproveTarget(property)}
                                                    className="flex-1 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                                                >
                                                    <ShieldCheck className="h-4 w-4" />
                                                    Rehabilitar
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        )
                    })
                )}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={safePage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    >
                        <ChevronLeft className="h-4 w-4 mr-1" />
                        Anterior
                    </Button>
                    <span className="text-xs font-bold text-zinc-500 px-3">
                        Página {safePage} de {totalPages}
                    </span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={safePage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    >
                        Siguiente
                        <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                </div>
            )}

            {/* Modal Inhabilitar con Motivo */}
            <Dialog
                open={Boolean(blockTarget)}
                onOpenChange={(open) => {
                    if (!open && !submitting) {
                        setBlockTarget(null)
                        setBlockReason('')
                    }
                }}
            >
                <DialogContent className="border-zinc-200 rounded-2xl max-w-md">
                    <DialogHeader>
                        <DialogTitle className="text-zinc-900 font-black flex items-center gap-2">
                            <ShieldAlert className="h-5 w-5 text-red-600" />
                            Inhabilitar Propiedad
                        </DialogTitle>
                        <DialogDescription className="text-zinc-600">
                            Se ocultará <span className="font-bold text-zinc-900">{blockTarget?.title}</span> del catálogo público, se notificará al agente y se abrirá un ticket de soporte para su corrección.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 py-2">
                        <Label htmlFor="moderation-reason" className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                            Motivo del bloqueo (visible para el agente)
                        </Label>
                        <Textarea
                            id="moderation-reason"
                            rows={4}
                            value={blockReason}
                            onChange={(e) => setBlockReason(e.target.value)}
                            placeholder="Ej: Las fotografías incluyen números telefónicos o el precio no corresponde al inmueble."
                            className="bg-zinc-50 border-zinc-200 text-zinc-900"
                        />
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={submitting}
                            onClick={() => setBlockTarget(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            disabled={submitting || blockReason.trim().length < 5}
                            onClick={handleBlockConfirm}
                            className="bg-red-600 hover:bg-red-700 text-white gap-2"
                        >
                            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                            Inhabilitar y Notificar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal Rehabilitar */}
            <StatusModal
                open={Boolean(approveTarget)}
                onOpenChange={(open) => {
                    if (!open && !submitting) setApproveTarget(null)
                }}
                type="info"
                title="¿Rehabilitar propiedad?"
                description={`"${approveTarget?.title || 'Esta propiedad'}" volverá a mostrarse en el catálogo público y se marcará el ticket asociado como resuelto.`}
                confirmLabel="Sí, rehabilitar publicación"
                onConfirm={handleApproveConfirm}
                onCancel={() => setApproveTarget(null)}
                loading={submitting}
            />
        </div>
    )
}
