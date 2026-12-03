import { useEffect, useState } from 'react'
import type { Language } from './types/bioguard'
import { Navbar } from './components/Navbar'
import { DashboardSection } from './components/DashboardSection'
import { HowItWorksSection } from './components/HowItWorksSection'
import { LimitationsSection } from './components/LimitationsSection'
import { FooterSection } from './components/FooterSection'

export function App() {
  const [language, setLanguage] = useState<Language>('en')

  useEffect(() => {
    document.documentElement.lang = language === 'kn' ? 'kn' : 'en'
  }, [language])

  return (
    <div className="min-h-screen bg-[#F4F6F1] text-[#18201B]">
      <Navbar language={language} onToggleLanguage={setLanguage} />
      <main>
        <DashboardSection language={language} />
        <HowItWorksSection language={language} />
        <LimitationsSection language={language} />
      </main>
      <FooterSection language={language} />
    </div>
  )
}

export default App
