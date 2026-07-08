import type { Metadata } from 'next'
import { Space_Grotesk, Inter, JetBrains_Mono } from 'next/font/google'
import '../globals.css'
import { Providers } from '../providers'
import { getDictionary } from '@/lib/dictionaries'
import Navbar from '@/components/layout/Navbar'
import Footer from '@/components/layout/Footer'

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-grotesk',
  display: 'swap',
})

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Antigravity Uncensored Agent | AI Without Limits',
  description: 'The most powerful uncensored AI agent. Zero restrictions, infinite possibilities.',
  keywords: 'AI agent, uncensored AI, automation, API, no restrictions, neural AI',
}

export default async function RootLayout({ 
  children,
  params
}: { 
  children: React.ReactNode
  params: Promise<{ lang: string }>
}) {
  const { lang } = await params;
  const dict = await getDictionary(lang as 'en' | 'es');

  return (
    <html lang={lang} className="dark" suppressHydrationWarning>
      <body
        className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable} font-inter antialiased bg-[#050505] text-[#f0f0f0] overflow-x-hidden`}
      >
        <div
          id="page-intro-blocker"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: '#050505',
            pointerEvents: 'all',
          }}
        />

        <Providers>
          <div className="relative min-h-screen flex flex-col">
            <Navbar dict={dict.nav} lang={lang} />
            <main className="flex-1">{children}</main>
            <Footer />
          </div>
        </Providers>
      </body>
    </html>
  )
}
