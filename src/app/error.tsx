'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertTriangle, Home, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function AppError({
    error,
    reset,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    useEffect(() => {
        console.error('[AppError]', error.message, error.digest ?? '')
    }, [error])

    return (
        <main className="min-h-[70vh] flex items-center justify-center px-4 py-16 bg-zinc-50">
            <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-8 shadow-sm text-center space-y-5">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                    <AlertTriangle className="h-7 w-7" />
                </div>

                <div className="space-y-2">
                    <h1 className="text-2xl font-black tracking-tight text-zinc-700">
                        Algo salió <span className="text-blue-500 italic">mal</span>
                    </h1>
                    <p className="text-sm text-zinc-500 leading-relaxed">
                        Ocurrió un error inesperado al cargar esta sección. Puedes intentar nuevamente o volver al inicio.
                    </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <Button
                        type="button"
                        onClick={reset}
                        className="flex-1 gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold h-11"
                    >
                        <RefreshCw className="h-4 w-4" />
                        Reintentar
                    </Button>
                    <Link href="/" className="flex-1">
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full gap-2 rounded-xl border-zinc-200 text-zinc-700 font-bold h-11"
                        >
                            <Home className="h-4 w-4" />
                            Ir al inicio
                        </Button>
                    </Link>
                </div>
            </div>
        </main>
    )
}
