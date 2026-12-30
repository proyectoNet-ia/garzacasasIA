import Link from 'next/link'
import { Building2, Home, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function NotFound() {
    return (
        <main className="min-h-[75vh] flex items-center justify-center px-4 py-16 bg-zinc-50">
            <div className="w-full max-w-lg rounded-3xl border border-zinc-200 bg-white p-8 sm:p-10 shadow-sm text-center space-y-6">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                    <Building2 className="h-8 w-8" />
                </div>

                <div className="space-y-2">
                    <p className="text-xs font-black uppercase tracking-widest text-blue-500">
                        Error 404
                    </p>
                    <h1 className="text-3xl font-black tracking-tight text-zinc-700">
                        Página no <span className="text-blue-500 italic">encontrada</span>
                    </h1>
                    <p className="text-sm text-zinc-500 leading-relaxed">
                        Es posible que esta propiedad ya no esté disponible o que el enlace haya cambiado.
                    </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <Link href="/propiedades" className="flex-1">
                        <Button className="w-full gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold h-11">
                            <Search className="h-4 w-4" />
                            Explorar propiedades
                        </Button>
                    </Link>
                    <Link href="/" className="flex-1">
                        <Button
                            variant="outline"
                            className="w-full gap-2 rounded-xl border-zinc-200 text-zinc-700 font-bold h-11"
                        >
                            <Home className="h-4 w-4" />
                            Volver al inicio
                        </Button>
                    </Link>
                </div>
            </div>
        </main>
    )
}
