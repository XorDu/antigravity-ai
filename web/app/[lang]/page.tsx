import HeroSection from '@/components/sections/HeroSection'
import StatsSection from '@/components/sections/StatsSection'
import { getDictionary } from '@/lib/dictionaries'

export default async function HomePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params
  const dict = await getDictionary(lang as 'en' | 'es')

  return (
    <>
      <HeroSection dict={dict.home} lang={lang} />
      <StatsSection />
    </>
  )
}
