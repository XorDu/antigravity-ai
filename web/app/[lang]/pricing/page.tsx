import { getDictionary } from '@/lib/dictionaries'
import PricingContent from '@/components/sections/PricingContent'

export default async function PricingPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params
  const dict = await getDictionary(lang as 'en' | 'es')

  return <PricingContent dict={dict.pricing} />
}
