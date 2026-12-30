import { notFound } from 'next/navigation'

export default function TestConnectionPage() {
    if (process.env.NODE_ENV !== 'development') {
        notFound()
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-zinc-50 p-4">
            <div className="max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-sm space-y-2">
                <h1 className="text-lg font-bold text-zinc-900">Entorno de Desarrollo</h1>
                <p className="text-sm text-zinc-500">
                    La página de diagnóstico está deshabilitada en producción y no expone datos de la base de datos.
                </p>
            </div>
        </div>
    )
}
