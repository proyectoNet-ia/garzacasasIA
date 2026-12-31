'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Lock, Loader2, Building2, Eye, EyeOff, ShieldCheck, CheckCircle2, ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import Link from 'next/link'
import { BrandLogo } from '@/components/brand/BrandLogo'

type PageState = 'loading' | 'ready' | 'invalid' | 'success'

export default function ResetPasswordPage() {
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [loading, setLoading] = useState(false)
    const [pageState, setPageState] = useState<PageState>('loading')
    const router = useRouter()
    const supabase = createClient()

    useEffect(() => {
        // Supabase handles the session from the URL fragment (#access_token=...) automatically.
        // We listen to the PASSWORD_RECOVERY auth event which fires once the session is ready.
        // This prevents the race condition of checking session before it's established.
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === 'PASSWORD_RECOVERY') {
                setPageState('ready')
            } else if (event === 'SIGNED_IN' && session) {
                setPageState('ready')
            }
        })

        // Fallback: if user arrives here with an active session
        const timeout = setTimeout(async () => {
            const { data: { session } } = await supabase.auth.getSession()
            if (session) {
                setPageState('ready')
            } else {
                setPageState('invalid')
                toast.error('El enlace de recuperación ha expirado. Solicita uno nuevo.')
            }
        }, 2500)

        return () => {
            subscription.unsubscribe()
            clearTimeout(timeout)
        }
    }, [])

    // Strength indicator
    const getStrength = (pw: string) => {
        let score = 0
        if (pw.length >= 8) score++
        if (/[A-Z]/.test(pw)) score++
        if (/[0-9]/.test(pw)) score++
        if (/[^A-Za-z0-9]/.test(pw)) score++
        return score
    }
    const strength = getStrength(password)
    const strengthLabel = ['', 'Débil', 'Regular', 'Buena', 'Fuerte'][strength]
    const strengthColor = ['', 'bg-red-500', 'bg-amber-500', 'bg-blue-500', 'bg-emerald-500'][strength]

    const handlePasswordUpdate = async (e: React.FormEvent) => {
        e.preventDefault()

        if (password !== confirmPassword) {
            toast.error('Las contraseñas no coinciden')
            return
        }
        if (password.length < 8) {
            toast.error('La contraseña debe tener al menos 8 caracteres')
            return
        }

        setLoading(true)
        try {
            const { error } = await supabase.auth.updateUser({ password })
            if (error) throw error

            setPageState('success')
            toast.success('¡Contraseña actualizada! Redirigiendo...')
            setTimeout(() => router.push('/login'), 2500)
        } catch (error: any) {
            console.error('Password update error:', error)
            toast.error(error.message || 'Error al actualizar la contraseña')
        } finally {
            setLoading(false)
        }
    }

    const renderBrand = () => (
        <div className="text-center mb-10">
            <Link href="/" className="inline-flex items-center gap-3">
                <BrandLogo
                    initialSurface="dark"
                    imgClassName="h-14 max-w-[260px]"
                    fallback={
                        <>
                            <div className="h-12 w-12 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-600/30">
                                <Building2 className="h-6 w-6 text-white" />
                            </div>
                            <span className="text-2xl font-black text-white tracking-tighter">
                                GARZA CASAS <span className="text-blue-500">IA</span>
                            </span>
                        </>
                    }
                />
            </Link>
        </div>
    )

    // ── Loading state ────────────────────────────────────────────────────────
    if (pageState === 'loading') {
        return (
            <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
                <div className="flex flex-col items-center gap-4 text-zinc-400">
                    <Loader2 className="h-10 w-10 animate-spin text-blue-500" />
                    <p className="text-sm font-medium">Verificando enlace de recuperación...</p>
                </div>
            </div>
        )
    }

    // ── Invalid / expired ────────────────────────────────────────────────────
    if (pageState === 'invalid') {
        return (
            <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4 relative overflow-hidden">
                <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[700px] bg-blue-600/5 rounded-full blur-[120px]" />
                </div>
                <div className="relative z-10 w-full max-w-md">
                    {renderBrand()}
                    <div className="bg-zinc-900 border border-white/10 rounded-[2rem] p-8 sm:p-10 shadow-2xl text-center space-y-5">
                        <div className="mx-auto w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                            <Lock className="h-7 w-7 text-red-400" />
                        </div>
                        <div className="space-y-1.5">
                            <h1 className="text-2xl font-black text-white uppercase tracking-tight">Enlace expirado</h1>
                            <p className="text-zinc-400 text-sm leading-relaxed">
                                Este enlace de recuperación ya no es válido. Solicita uno nuevo para continuar.
                            </p>
                        </div>
                        <Button
                            asChild
                            className="w-full h-13 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-black uppercase tracking-widest text-xs shadow-lg shadow-blue-500/20"
                        >
                            <Link href="/forgot-password">
                                Solicitar nuevo enlace
                                <ArrowRight className="ml-2 h-4 w-4" />
                            </Link>
                        </Button>
                    </div>
                </div>
            </div>
        )
    }

    // ── Success ──────────────────────────────────────────────────────────────
    if (pageState === 'success') {
        return (
            <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4 relative overflow-hidden">
                <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[700px] bg-blue-600/5 rounded-full blur-[120px]" />
                </div>
                <div className="relative z-10 w-full max-w-md">
                    {renderBrand()}
                    <div className="bg-zinc-900 border border-white/10 rounded-[2rem] p-8 sm:p-10 shadow-2xl text-center space-y-5">
                        <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center animate-in zoom-in">
                            <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                        </div>
                        <div className="space-y-1.5">
                            <h1 className="text-2xl font-black text-white uppercase tracking-tight">¡Contraseña actualizada!</h1>
                            <p className="text-zinc-400 text-sm">Redirigiendo al inicio de sesión...</p>
                        </div>
                    </div>
                </div>
            </div>
        )
    }

    // ── Ready: show form ─────────────────────────────────────────────────────
    return (
        <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4 relative overflow-hidden">
            {/* Background */}
            <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[700px] bg-blue-600/5 rounded-full blur-[120px]" />
                <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-indigo-600/5 rounded-full blur-[80px]" />
            </div>

            <div className="relative z-10 w-full max-w-md">
                {renderBrand()}

                {/* Card */}
                <div className="bg-zinc-900 border border-white/10 rounded-[2rem] p-8 sm:p-10 shadow-2xl space-y-6">
                    <div>
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 text-emerald-400 text-[10px] font-bold uppercase tracking-widest mb-3">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Enlace verificado
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tighter leading-tight">
                            Nueva contraseña
                        </h1>
                        <p className="text-zinc-500 text-sm mt-1">
                            Crea una contraseña segura de al menos 8 caracteres.
                        </p>
                    </div>

                    <form onSubmit={handlePasswordUpdate} className="space-y-5">
                        {/* New Password */}
                        <div className="space-y-2">
                            <Label htmlFor="password" className="text-zinc-400 text-xs font-bold uppercase tracking-wider">
                                Nueva contraseña
                            </Label>
                            <div className="relative">
                                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                                <Input
                                    id="password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    placeholder="Mínimo 8 caracteres"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                    disabled={loading}
                                    className="auth-dark-input h-13 pl-10 pr-11 bg-white/5 border-white/10 text-white placeholder:text-zinc-500 focus:border-blue-500 rounded-xl"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                                >
                                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </button>
                            </div>

                            {/* Strength bar */}
                            {password.length > 0 && (
                                <div className="space-y-1.5 pt-1">
                                    <div className="flex gap-1.5">
                                        {[1, 2, 3, 4].map((i) => (
                                            <div
                                                key={i}
                                                className={`h-1 flex-1 rounded-full transition-all duration-300 ${i <= strength ? strengthColor : 'bg-white/10'}`}
                                            />
                                        ))}
                                    </div>
                                    <p className="text-xs text-zinc-400">
                                        Seguridad: <span className="font-bold text-white">{strengthLabel}</span>
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Confirm Password */}
                        <div className="space-y-2">
                            <Label htmlFor="confirmPassword" className="text-zinc-400 text-xs font-bold uppercase tracking-wider">
                                Confirmar contraseña
                            </Label>
                            <div className="relative">
                                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                                <Input
                                    id="confirmPassword"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    placeholder="Repite tu contraseña"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    required
                                    disabled={loading}
                                    className={`auth-dark-input h-13 pl-10 bg-white/5 border-white/10 text-white placeholder:text-zinc-500 focus:border-blue-500 rounded-xl transition-colors ${
                                        confirmPassword && confirmPassword !== password ? 'border-red-500/70 focus:border-red-500' : ''
                                    }`}
                                />
                            </div>
                            {confirmPassword && confirmPassword !== password && (
                                <p className="text-xs text-red-400">Las contraseñas no coinciden</p>
                            )}
                        </div>

                        <Button
                            type="submit"
                            disabled={loading || (!!confirmPassword && confirmPassword !== password)}
                            className="w-full h-13 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-black uppercase tracking-widest text-xs group transition-all shadow-lg shadow-blue-500/20"
                        >
                            {loading ? (
                                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Actualizando...</>
                            ) : (
                                <>
                                    Guardar nueva contraseña
                                    <ArrowRight className="ml-2 h-4 w-4 group-hover:translate-x-1 transition-transform" />
                                </>
                            )}
                        </Button>
                    </form>
                </div>

                <p className="text-center text-zinc-500 text-xs mt-6">
                    © 2026 Garza Casas · <Link href="/" className="text-zinc-400 hover:text-white transition-colors">Volver al inicio</Link>
                </p>
            </div>
        </div>
    )
}
