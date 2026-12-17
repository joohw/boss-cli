import Navbar from '@/components/Navbar'
import Hero from '@/components/Hero'
import Demo from '@/components/Demo'
import Features from '@/components/Features'
import FAQ from '@/components/FAQ'
import Footer from '@/components/Footer'
import StructuredData from '@/components/StructuredData'
import { SITE_URL, REPO, DESCRIPTION } from '@/lib/site'

export default function Home() {
  return <div className="landing">
    <StructuredData data={{
      '@context': 'https://schema.org',
      '@type': 'SoftwareSourceCode',
      name: 'boss-cli', url: SITE_URL, description: DESCRIPTION,
      codeRepository: REPO, operatingSystem: ['Windows x64', 'macOS'], inLanguage: 'zh-CN',
    }} />
    <Navbar />
    <main>
      <Hero />
      <Demo />
      <Features />
      <FAQ />
    </main>
    <Footer />
  </div>
}
