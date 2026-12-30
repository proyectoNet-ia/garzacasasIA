import { Navbar } from "@/components/layout/Navbar"
import { Footer } from "@/components/layout/Footer"
import { Hero } from "@/components/marketing/Hero"
import { FeaturedProperties } from "@/components/marketing/FeaturedProperties"
import { BentoFeatures } from "@/components/marketing/BentoFeatures"
import { Agents } from "@/components/marketing/Agents"
import { Services } from "@/components/marketing/Services"
import { Advantages } from "@/components/marketing/Advantages"
import { Pricing } from "@/components/marketing/Pricing"
import { Contact } from "@/components/marketing/Contact"
import { CTA } from "@/components/marketing/CTA"
import { getSiteSettings } from "@/lib/settings"
import { ScrollReveal } from "@/components/ui/ScrollReveal"
import { ZoneExplorer } from "@/components/marketing/ZoneExplorer"

export const revalidate = 300

// Oculto temporalmente hasta completar el contenido de Services; cambiar a true para reactivar.
const SHOW_SERVICES_SECTION = false

export default async function Home() {
  const heroConfig = await getSiteSettings('hero_config')
  const contactConfig = await getSiteSettings('contact_config') || {
    phone: "+52 (55) 1234-5678",
    email: "contacto@garzacasas.com",
    instagram: "https://instagram.com",
    facebook: "https://facebook.com",
    whatsapp: "https://wa.me/525512345678"
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://garzacasas.com'
  const socialLinks = [
    contactConfig.instagram,
    contactConfig.facebook,
    contactConfig.linkedin,
    contactConfig.twitter,
    contactConfig.youtube,
  ].filter((url): url is string => typeof url === 'string' && url.startsWith('http'))

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'RealEstateAgent',
        name: 'Garza Casas',
        url: siteUrl,
        telephone: contactConfig.phone || undefined,
        email: contactConfig.email || undefined,
        areaServed: 'MX',
        sameAs: socialLinks.length > 0 ? socialLinks : undefined,
      },
      {
        '@type': 'WebSite',
        name: 'Garza Casas',
        url: siteUrl,
        inLanguage: 'es-MX',
        potentialAction: {
          '@type': 'SearchAction',
          target: `${siteUrl}/propiedades`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  }

  return (
    <div className="min-h-screen bg-white text-zinc-700 selection:bg-blue-600/30 selection:text-blue-900 font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <Navbar contactConfig={contactConfig} />

      <main>
        <Hero config={heroConfig} />

        {/* Real Data Properties Section */}
        <FeaturedProperties limit={6} randomize={true} />

        {/* Services Section (oculta temporalmente; reactivar con SHOW_SERVICES_SECTION) */}
        {SHOW_SERVICES_SECTION && <Services />}

        {/* Zone Explorer Section */}
        <ZoneExplorer />

        {/* Bento Grid Features Section */}
        <BentoFeatures />

        {/* Advantages Section */}
        <Advantages />

        {/* Call to Action Section */}
        <CTA />

        {/* Agents Section */}
        <Agents />

        {/* Pricing Section */}
        <Pricing />

        {/* Contact Section */}
        <Contact contactConfig={contactConfig} />

        {/* Decorative Quote / Impact Section */}
        <section className="py-24 relative overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-[1px] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
          <div className="container mx-auto px-4 text-center md:px-6">
            <ScrollReveal distance={80} className="max-w-3xl mx-auto space-y-6">
              <h2 className="text-4xl font-black italic tracking-tighter sm:text-5xl opacity-80 font-heading">
                "La IA no reemplaza al agente, lo hace extraordinario."
              </h2>
              <div className="h-1 w-20 bg-blue-600 mx-auto rounded-full" />
              <p className="text-zinc-500 font-medium">Liderando el cambio en el mercado inmobiliario de toda la República Mexicana.</p>
            </ScrollReveal>
          </div>
        </section>
      </main>

      <Footer contactConfig={contactConfig} />
    </div>
  )
}
