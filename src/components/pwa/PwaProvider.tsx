"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, Share, WifiOff, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "garza-pwa-install-dismissed";

export function PwaProvider() {
  const pathname = usePathname();
  const [isOffline, setIsOffline] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {
          // Silent fail on unsupported contexts
        });
    }

    const updateOnlineStatus = () => setIsOffline(!navigator.onLine);
    updateOnlineStatus();
    window.addEventListener("online", updateOnlineStatus);
    window.addEventListener("offline", updateOnlineStatus);

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;

    const wasDismissed = localStorage.getItem(DISMISS_KEY) === "1";
    setDismissed(wasDismissed || isStandalone);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    const isIos =
      /iphone|ipad|ipod/i.test(window.navigator.userAgent) && !isStandalone;
    if (isIos && !wasDismissed) {
      setShowIosHint(true);
    }

    return () => {
      window.removeEventListener("online", updateOnlineStatus);
      window.removeEventListener("offline", updateOnlineStatus);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
      setDismissed(true);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
    setShowIosHint(false);
  };

  const hideInstallPrompt =
    pathname?.startsWith("/admin") ||
    pathname?.startsWith("/dashboard") ||
    pathname === "/offline";

  return (
    <>
      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-zinc-950/95 px-4 py-2 text-xs font-medium text-white shadow-lg backdrop-blur"
        >
          <WifiOff className="h-3.5 w-3.5 text-amber-400" />
          <span>Modo sin conexión · Contenido guardado</span>
        </div>
      )}

      {!hideInstallPrompt && !dismissed && (installPrompt || showIosHint) && (
        <div className="fixed bottom-4 right-4 z-40 max-w-xs rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/icons/icon-192x192.png"
                alt="Garza Casas"
                className="h-10 w-10 rounded-xl border border-zinc-100 object-cover"
              />
              <div>
                <p className="text-xs font-bold text-zinc-950">
                  Instalar Garza Casas
                </p>
                <p className="text-[11px] text-zinc-500">
                  {showIosHint
                    ? "Toca Compartir y «Añadir a pantalla de inicio»"
                    : "Úsala como app incluso sin conexión"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Cerrar aviso de instalación"
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {installPrompt ? (
            <button
              type="button"
              onClick={handleInstall}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-950 px-3 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" />
              Instalar aplicación
            </button>
          ) : (
            <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-zinc-50 px-2.5 py-1.5 text-[11px] text-zinc-600">
              <Share className="h-3.5 w-3.5 shrink-0 text-zinc-900" />
              <span>Safari: Compartir → Añadir a inicio</span>
            </div>
          )}
        </div>
      )}
    </>
  );
}
