import type { Language } from '../types/bioguard'
import { TRANSLATIONS } from '../i18n/translations'

interface HowItWorksSectionProps {
  language: Language
}

export function HowItWorksSection({ language }: HowItWorksSectionProps) {
  const t = TRANSLATIONS[language].howItWorks

  return (
    <section id="how-it-works" className="bg-[#F4F6F1] py-10 sm:py-12">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <h2 className="text-2xl font-bold tracking-[-0.02em] text-[#18201B] sm:text-[28px]">
          {t.heading}
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#18201B] sm:text-[15px]">
          {t.body}
        </p>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#5C665E]">
          {t.model}
        </p>
      </div>
    </section>
  )
}
