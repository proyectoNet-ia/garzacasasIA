import type { Metadata, Viewport } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";
import { InteractionsProvider } from "@/providers/InteractionsProvider";
import { SearchProvider } from "@/providers/SearchProvider";
import { ComparisonTray } from "@/components/marketing/ComparisonTray";
import { DynamicFavicon } from "@/components/DynamicFavicon";
import { Toaster } from "sonner";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import { CookieConsentBanner } from "@/components/layout/CookieConsentBanner";
import { PwaProvider } from "@/components/pwa/PwaProvider";
import { BrandProvider } from "@/providers/BrandProvider";
import { getSiteSettings } from "@/lib/settings";

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
};

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://garzacasas.com'

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  display: "swap",
});

const DEFAULT_SEO_TITLE = 'Garza Casas | Bienes Raíces Premium en México'
const DEFAULT_SEO_DESCRIPTION = 'Plataforma inmobiliaria inteligente con análisis predictivo basado en datos INEGI. Encuentra casas, departamentos y terrenos en México con tecnología IA.'
const DEFAULT_SEO_KEYWORDS = ['bienes raices mexico', 'casas en venta', 'departamentos en renta', 'inmuebles mexico', 'garza casas', 'inteligencia artificial inmobiliaria', 'propiedades INEGI']

export async function generateMetadata(): Promise<Metadata> {
  const seoConfig = await getSiteSettings('seo_config')
  const title = seoConfig?.title?.trim() || DEFAULT_SEO_TITLE
  const description = seoConfig?.description?.trim() || DEFAULT_SEO_DESCRIPTION
  const keywords = seoConfig?.keywords?.trim()
    ? seoConfig.keywords.split(',').map((k: string) => k.trim()).filter(Boolean)
    : DEFAULT_SEO_KEYWORDS

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: title,
      template: '%s | Garza Casas',
    },
    description,
    keywords,
    authors: [{ name: 'Garza Casas', url: siteUrl }],
    creator: 'Garza Casas',
    publisher: 'Garza Casas',
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, 'max-image-preview': 'large' },
    },
    openGraph: {
      type: 'website',
      locale: 'es_MX',
      url: siteUrl,
      siteName: 'Garza Casas',
      title,
      description,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
    alternates: {
      canonical: siteUrl,
    },
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: 'any' },
        { url: '/site-icon-default.png', type: 'image/png' },
      ],
      shortcut: '/favicon.ico',
      apple: [
        { url: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
      ],
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: 'default',
      title: 'Garza Casas',
    },
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [brandLogos, iconConfig] = await Promise.all([
    getSiteSettings('brand_config'),
    getSiteSettings('icon_config')
  ])
  const siteIconUrl = iconConfig?.site_icon_url || null

  return (
    <html lang="es">
      <head>
        <link rel="icon" href={siteIconUrl || "/favicon.ico"} sizes="any" />
        <link rel="apple-touch-icon" href={siteIconUrl || "/icons/icon-512x512.png"} />
      </head>
      <body className={`${montserrat.variable} font-montserrat antialiased bg-white text-zinc-950 transition-colors duration-300`}>
        <DynamicFavicon initialFaviconUrl={siteIconUrl} />
        <ScrollToTop />
        <BrandProvider initialLogos={brandLogos}>
          <InteractionsProvider>
            <SearchProvider>
              {children}
              <ComparisonTray />
              <CookieConsentBanner />
              <PwaProvider />
              <Toaster position="top-right" richColors />
            </SearchProvider>
          </InteractionsProvider>
        </BrandProvider>
      </body>

    </html>
  );
}
