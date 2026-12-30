'use client'

import { useEffect } from 'react'

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    useEffect(() => {
        console.error('[GlobalError]', error.message, error.digest ?? '')
    }, [error])

    return (
        <html lang="es">
            <body className="min-h-screen bg-zinc-50 flex items-center justify-center px-4 font-sans text-zinc-700">
                <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-8 shadow-sm text-center space-y-5">
                    <h1 className="text-2xl font-black tracking-tight text-zinc-700">
                        Error crítico en la aplicación
                    </h1>
                    <p className="text-sm text-zinc-500">
                        Estamos teniendo un inconveniente temporal. Recarga la página para continuar.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3">
                        <button
                            type="button"
                            onClick={reset}
                            className="flex-1 rounded-xl bg-[#0b3a7b] px-4 py-3 text-sm font-bold text-white hover:opacity-95"
                        >
                            Reintentar
                        </button>
                        <a
                            href="/"
                            className="flex-1 rounded-xl border border-zinc-200 px-4 py-3 text-sm font-bold text-zinc-700 hover:bg-zinc-50"
                        >
                            Inicio
                        </a>
                    </div>
                </div>
            </body>
        </html>
    )
}
