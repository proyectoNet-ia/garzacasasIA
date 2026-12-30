'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Building2, Loader2, User, Mail, Phone, Lock, ArrowRight, CheckCircle2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import Link from 'next/link'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { formatPhone } from '@/hooks/usePhoneFormat'
import { normalizePlanFeatures, syncFeatureBulletsWithLimits, getPlanDurationMonths, formatDurationLabel, formatPlanTitle } from '@/lib/plans'

interface RegistroPlan {
    id: string
    name: string
    monthly_price: number
    duration_months: number
    description: string | null
    features: string[]
    properties_limit: number
    images_per_property: number
}

const OFFLINE_FALLBACK_FEATURES = [
    'Hasta 3 propiedades',
    '3 imágenes por propiedad',
    'Dashboard básico',
    'Soporte vía email',
]

export default function RegistroPage() {
    const [step, setStep] = useState<1 | 2>(1)
    const [loading, setLoading] = useState(false)
    const [planInfo, setPlanInfo] = useState<RegistroPlan | null>(null)
    const [loadingPlan, setLoadingPlan] = useState(true)
    const router = useRouter()
    const supabase = createClient()

    useEffect(() => {
        let isMounted = true

        async function loadRegistrationPlan() {
            try {
                const { data, error } = await supabase
                    .from('subscriptions_config')
                    .select('id, name, monthly_price, duration_months, description, features, properties_limit, images_per_property, cta_type')
                    .order('priority', { ascending: true })

                if (!error && data && data.length > 0 && isMounted) {
                    const selected =
                        data.find((p: any) => p.cta_type === 'register') ||
                        data.find((p: any) => p.name === 'Gratis') ||
                        data.find((p: any) => Number(p.monthly_price ?? 0) === 0) ||
                        data[0]

                    const propsLimit = selected.properties_limit !== null && selected.properties_limit !== undefined
                        ? Number(selected.properties_limit)
                        : 3
                    const imgsLimit = selected.images_per_property !== null && selected.images_per_property !== undefined
                        ? Number(selected.images_per_property)
                        : 3
                    const rawFeatures = normalizePlanFeatures(selected.features)

                    setPlanInfo({
                        id: selected.id,
                        name: selected.name || 'Gratis',
                        monthly_price: Number(selected.monthly_price ?? 0),
                        duration_months: getPlanDurationMonths(selected),
                        description: selected.description || null,
                        features: syncFeatureBulletsWithLimits(rawFeatures, propsLimit, imgsLimit, {
                            ensureBullets: rawFeatures.length === 0,
                        }),
                        properties_limit: propsLimit,
                        images_per_property: imgsLimit,
                    })
                }
            } catch (err) {
                console.error('Error cargando plan inicial en registro:', err)
            } finally {
                if (isMounted) setLoadingPlan(false)
            }
        }

        loadRegistrationPlan()
        return () => {
            isMounted = false
        }
    }, [supabase])

    const [form, setForm] = useState({
        full_name: '',
        email: '',
        phone: '',
        password: '',
        confirm_password: '',
    })

    const update = (field: string, value: string) =>
        setForm(prev => ({ ...prev, [field]: value }))

    const handleNextStep = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!form.full_name || !form.email || !form.phone) {
            toast.error('Por favor completa todos los campos')
            return
        }

        setLoading(true)
        try {
            // Validación server-side: dominios desechables, alias Gmail, duplicados y huella histórica
            const res = await fetch('/api/auth/validate-signup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: form.email.trim(),
                    phone: form.phone.trim(),
                }),
            })

            const data = await res.json().catch(() => ({}))
            if (!res.ok || !data?.eligible) {
                toast.error(data?.error || 'No pudimos validar tus datos. Verifica tu correo y teléfono.')
                return
            }

            setStep(2)
        } catch (error) {
            console.error('Validation error:', error)
            toast.error('Error de conexión al validar tus datos. Intenta nuevamente.')
        } finally {
            setLoading(false)
        }
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (form.password !== form.confirm_password) {
            toast.error('Las contraseñas no coinciden')
            return
        }
        if (form.password.length < 8) {
            toast.error('La contraseña debe tener mínimo 8 caracteres')
            return
        }

        setLoading(true)
        try {
            // 1. Create Auth user
            // Get the current site URL for the email redirect
            const siteUrl = window.location.origin

            const { data: authData, error: authError } = await supabase.auth.signUp({
                email: form.email,
                password: form.password,
                options: {
                    emailRedirectTo: `${siteUrl}/auth/callback`,
                    data: {
                        full_name: form.full_name,
                        phone: form.phone,
                    }
                }
            })

            if (authError) throw authError
            if (!authData.user) throw new Error('No se pudo crear el usuario')

            // 2. Upsert profile with agent role and plan info
            const { error: profileError } = await supabase
                .from('profiles')
                .upsert({
                    id: authData.user.id,
                    full_name: form.full_name,
                    phone: form.phone,
                    whatsapp: form.phone,
                    role: 'agent',
                    subscription_plan: planInfo && planInfo.monthly_price === 0 ? planInfo.name : 'Gratis',
                    updated_at: new Date().toISOString(),
                })

            if (profileError) {
                console.error('Profile error:', profileError)
                if (
                    profileError.code === '23505' ||
                    profileError.message?.includes('PHONE_ALREADY_IN_USE') ||
                    profileError.message?.includes('WHATSAPP_ALREADY_IN_USE')
                ) {
                    toast.error('Este número de teléfono o WhatsApp ya está vinculado a otra cuenta.')
                }
            }

            // 3. Registrar huella anti-abuso del plan gratuito en servidor
            await fetch('/api/auth/claim-free-plan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: authData.user.id }),
            }).catch(() => {})

            toast.success('¡Cuenta creada! Revisa tu correo para verificarla.')
            router.push(`/verifica-correo?email=${encodeURIComponent(form.email)}`)

        } catch (error: any) {
            console.error('Signup error:', error)
            if (error.message?.includes('already registered') || error.message?.includes('User already registered')) {
                toast.error('Este email ya está registrado. ¿Quieres iniciar sesión?')
            } else {
                toast.error(error.message || 'Error al crear la cuenta')
            }
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4 relative overflow-hidden">
            {/* Background */}
            <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-blue-600/5 rounded-full blur-[120px]" />
                <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-indigo-600/5 rounded-full blur-[80px]" />
            </div>

            <div className="relative z-10 w-full max-w-5xl">
                {/* Logo */}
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

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 overflow-hidden rounded-[2.5rem] border border-white/10 shadow-2xl">
                    {/* LEFT: Plan Info (sincronizado con /admin/packages) */}
                    <div className="bg-zinc-900 p-10 lg:p-14 flex flex-col justify-between gap-10 border-r border-white/5">
                        {loadingPlan ? (
                            <div className="space-y-6 animate-pulse">
                                <div className="h-7 w-32 rounded-full bg-white/10" />
                                <div className="space-y-3">
                                    <div className="h-14 w-36 rounded-2xl bg-white/10" />
                                    <div className="h-4 w-full rounded bg-white/10" />
                                    <div className="h-4 w-4/5 rounded bg-white/10" />
                                </div>
                                <div className="space-y-4 pt-2">
                                    {[1, 2, 3, 4].map((idx) => (
                                        <div key={idx} className="flex items-center gap-3">
                                            <div className="h-4 w-4 rounded-full bg-white/10 shrink-0" />
                                            <div className="h-4 w-48 rounded bg-white/10" />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-6">
                                <div className="inline-flex items-center gap-2 rounded-full bg-blue-600/10 px-4 py-2 text-[10px] font-black uppercase tracking-widest text-blue-400 border border-blue-600/20">
                                    <Sparkles className="h-3 w-3" />
                                    {formatPlanTitle(planInfo?.name || 'Gratis', planInfo?.duration_months ?? 3)}
                                </div>
                                <div>
                                    <div className="flex items-end gap-2 mb-2">
                                        <span className="text-6xl font-black text-white">
                                            {planInfo && planInfo.monthly_price > 0
                                                ? `$${Math.floor(planInfo.monthly_price).toLocaleString('es-MX')}`
                                                : '$0'}
                                        </span>
                                        <span className="text-zinc-500 font-bold mb-3">/ {formatDurationLabel(planInfo?.duration_months ?? 3).toLowerCase()}</span>
                                    </div>
                                    <p className="text-zinc-400 text-sm leading-relaxed">
                                        {planInfo?.description || 'Comienza sin costo y crece con las herramientas más avanzadas del mercado inmobiliario.'}
                                    </p>
                                </div>
                                <ul className="space-y-4">
                                    {(planInfo?.features && planInfo.features.length > 0
                                        ? planInfo.features
                                        : OFFLINE_FALLBACK_FEATURES
                                    ).map((feature, i) => (
                                        <li key={`${i}-${feature}`} className="flex items-center gap-3 text-sm text-zinc-300 font-medium">
                                            <CheckCircle2 className="h-4 w-4 text-blue-500 shrink-0" />
                                            {feature}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        <p className="text-xs text-zinc-400 font-medium">
                            Sin tarjeta de crédito • Sin compromisos • Cancela cuando quieras
                        </p>
                    </div>

                    {/* RIGHT: Registration Form */}
                    <div className="bg-zinc-950 p-10 lg:p-14 flex flex-col justify-center">
                        {/* Step indicator */}
                        <div className="flex items-center gap-3 mb-8">
                            {[1, 2].map(s => (
                                <div key={s} className="flex items-center gap-2">
                                    <div className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-black transition-all duration-300 ${step >= s
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white/5 text-zinc-600 border border-white/10'
                                        }`}>
                                        {s}
                                    </div>
                                    {s === 1 && <div className={`h-px w-10 transition-all duration-500 ${step === 2 ? 'bg-blue-600' : 'bg-white/10'}`} />}
                                </div>
                            ))}
                            <span className="text-xs text-zinc-500 font-bold uppercase tracking-widest ml-2">
                                {step === 1 ? 'Datos personales' : 'Configura tu acceso'}
                            </span>
                        </div>

                        <h1 className="text-3xl font-black text-white uppercase tracking-tighter mb-2">
                            {step === 1 ? 'Crea tu cuenta' : 'Elige tu contraseña'}
                        </h1>
                        <p className="text-zinc-500 text-sm mb-8">
                            {step === 1 ? 'Solo toma 2 minutos.' : 'Casi listo. Elige una contraseña segura.'}
                        </p>

                        {step === 1 ? (
                            <form onSubmit={handleNextStep} className="space-y-5">
                                <div className="space-y-2">
                                    <Label className="text-zinc-400 text-xs font-bold uppercase tracking-wider">Nombre completo</Label>
                                    <div className="relative">
                                        <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                                        <Input
                                            name="name"
                                            autoComplete="name"
                                            value={form.full_name}
                                            onChange={e => update('full_name', e.target.value)}
                                            placeholder="Ej. Carlos Garza"
                                            required
                                            className="auth-dark-input h-13 pl-10 bg-white/5 border-white/10 text-white placeholder:text-zinc-400 focus:border-blue-500 rounded-xl"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-400 text-xs font-bold uppercase tracking-wider">Email</Label>
                                    <div className="relative">
                                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                                        <Input
                                            type="email"
                                            name="email"
                                            autoComplete="email"
                                            value={form.email}
                                            onChange={e => update('email', e.target.value)}
                                            placeholder="tu@email.com"
                                            required
                                            className="auth-dark-input h-13 pl-10 bg-white/5 border-white/10 text-white placeholder:text-zinc-400 focus:border-blue-500 rounded-xl"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-400 text-xs font-bold uppercase tracking-wider">Teléfono</Label>
                                    <div className="relative">
                                        <Phone className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                                        <Input
                                            type="tel"
                                            name="tel"
                                            autoComplete="tel"
                                            value={form.phone}
                                            onChange={e => update('phone', formatPhone(e.target.value))}
                                            placeholder="(812) 000-0000"
                                            required
                                            maxLength={14}
                                            className="auth-dark-input h-13 pl-10 bg-white/5 border-white/10 text-white placeholder:text-zinc-400 focus:border-blue-500 rounded-xl"
                                        />
                                    </div>
                                </div>
                                <Button type="submit" className="w-full h-13 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black uppercase tracking-widest text-xs mt-2 group">
                                    Continuar
                                    <ArrowRight className="ml-2 h-4 w-4 group-hover:translate-x-1 transition-transform" />
                                </Button>
                            </form>
                        ) : (
                            <form onSubmit={handleSubmit} className="space-y-5">
                                <div className="space-y-2">
                                    <Label className="text-zinc-400 text-xs font-bold uppercase tracking-wider">Contraseña</Label>
                                    <div className="relative">
                                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                                        <Input
                                            type="password"
                                            name="new-password"
                                            autoComplete="new-password"
                                            value={form.password}
                                            onChange={e => update('password', e.target.value)}
                                            placeholder="Mínimo 8 caracteres"
                                            required
                                            minLength={8}
                                            className="auth-dark-input h-13 pl-10 bg-white/5 border-white/10 text-white placeholder:text-zinc-400 focus:border-blue-500 rounded-xl"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-zinc-400 text-xs font-bold uppercase tracking-wider">Confirmar contraseña</Label>
                                    <div className="relative">
                                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                                        <Input
                                            type="password"
                                            name="confirm-password"
                                            autoComplete="new-password"
                                            value={form.confirm_password}
                                            onChange={e => update('confirm_password', e.target.value)}
                                            placeholder="Repite tu contraseña"
                                            required
                                            className="auth-dark-input h-13 pl-10 bg-white/5 border-white/10 text-white placeholder:text-zinc-400 focus:border-blue-500 rounded-xl"
                                        />
                                    </div>
                                </div>

                                {/* Password strength indicator */}
                                <div className="flex gap-1.5 h-1.5">
                                    {[...Array(4)].map((_, i) => (
                                        <div key={i} className={`flex-1 rounded-full transition-all duration-300 ${form.password.length > i * 3
                                            ? i < 2 ? 'bg-red-500' : i < 3 ? 'bg-orange-500' : 'bg-green-500'
                                            : 'bg-white/10'
                                            }`} />
                                    ))}
                                </div>
                                <p className="text-xs text-zinc-600">
                                    {form.password.length === 0 ? 'Ingresa una contraseña' :
                                        form.password.length < 6 ? 'Muy corta' :
                                            form.password.length < 10 ? 'Aceptable' :
                                                form.password.length < 14 ? 'Buena' : 'Excelente'}
                                </p>

                                <div className="flex gap-3 mt-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setStep(1)}
                                        className="flex-1 h-13 rounded-xl border-white/15 bg-white/5 text-zinc-200 hover:text-white hover:bg-white/10 hover:border-white/25 font-black uppercase tracking-widest text-xs"
                                    >
                                        Atrás
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={loading}
                                        className="flex-[2] h-13 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black uppercase tracking-widest text-xs group"
                                    >
                                        {loading ? (
                                            <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creando cuenta...</>
                                        ) : (
                                            <>Crear cuenta gratis <ArrowRight className="ml-2 h-4 w-4" /></>
                                        )}
                                    </Button>
                                </div>
                            </form>
                        )}

                        <p className="text-center text-zinc-400 text-xs mt-8">
                            ¿Ya tienes cuenta?{' '}
                            <Link href="/login" className="text-blue-500 hover:text-blue-400 font-bold transition-colors">
                                Inicia sesión
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    )
}
