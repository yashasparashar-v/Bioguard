import type { Language } from '../types/bioguard'
import { TRANSLATIONS } from '../i18n/translations'

interface FooterSectionProps {
  language: Language
}

export function FooterSection({ language }: FooterSectionProps) {
  const t = TRANSLATIONS[language].footer

  return (
    <footer className="border-t border-[#DDE2DA] bg-[#F4F6F1] py-6">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <p className="text-xs leading-relaxed text-[#5C665E]">{t.line}</p>
      </div>
    </footer>
  )
}
