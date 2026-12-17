"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Building2, Heart, Home, RefreshCw, WifiOff } from "lucide-react";

export default function OfflinePage() {
  useEffect(() => {
    const handleOnline = () => {
      window.location.reload();
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, []);

  return (
    <main className="min-h-screen bg-zinc-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-950 text-white">
          <WifiOff className="h-6 w-6" />
        </div>

        <h1 className="text-xl font-bold tracking-tight text-zinc-950">
          Sin conexión a internet
        </h1>
        <p className="mt-2 text-sm text-zinc-600 leading-relaxed">
          Esta página no está guardada en tu dispositivo todavía. Puedes
          reintentar o abrir las secciones cacheadas de Garza Casas.
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 active:scale-[0.99]"
        >
          <RefreshCw className="h-4 w-4" />
          Reintentar conexión
        </button>

        <div className="mt-6 border-t border-zinc-100 pt-5">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-zinc-400">
            Acceso rápido en caché
          </p>
          <div className="grid grid-cols-3 gap-2">
            <Link
              href="/"
              className="flex flex-col items-center gap-1.5 rounded-xl border border-zinc-200 p-3 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              <Home className="h-4 w-4 text-zinc-900" />
              Inicio
            </Link>
            <Link
              href="/propiedades"
              className="flex flex-col items-center gap-1.5 rounded-xl border border-zinc-200 p-3 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              <Building2 className="h-4 w-4 text-zinc-900" />
              Propiedades
            </Link>
            <Link
              href="/favoritos"
              className="flex flex-col items-center gap-1.5 rounded-xl border border-zinc-200 p-3 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              <Heart className="h-4 w-4 text-zinc-900" />
              Favoritos
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
