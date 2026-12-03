import type { Language } from '../types/bioguard'
import { TRANSLATIONS } from '../i18n/translations'

interface LimitationsSectionProps {
  language: Language
}

export function LimitationsSection({ language }: LimitationsSectionProps) {
  const limits = TRANSLATIONS[language].limits
  const next = TRANSLATIONS[language].next

  return (
    <section id="limits" className="bg-[#F4F6F1] pt-8 pb-14 sm:pt-10 sm:pb-16">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <h2 className="text-2xl font-bold tracking-[-0.02em] text-[#18201B] sm:text-[28px]">
          {limits.heading}
        </h2>
        <ul className="mt-4 list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-[#18201B]">
          {limits.bullets.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>

        <div className="mt-10">
          <h3 className="text-base font-bold text-[#18201B]">{next.heading}</h3>
          <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-[#5C665E]">
            {next.body}
          </p>
        </div>
      </div>
    </section>
  )
}
