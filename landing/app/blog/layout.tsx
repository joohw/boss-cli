import Footer from '@/components/Footer'
import Navbar from '@/components/Navbar'

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-50">
      <Navbar />
      <div className="mx-auto w-[94%] max-w-[1248px] flex-1 border-x border-slate-800">
        {children}
      </div>
      <Footer />
    </div>
  )
}
