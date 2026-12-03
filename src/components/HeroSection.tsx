import type { Language } from '../types/bioguard'
import { TRANSLATIONS } from '../i18n/translations'

interface HeroSectionProps {
  language: Language
}

export function HeroSection({ language }: HeroSectionProps) {
  const t = TRANSLATIONS[language].hero

  return (
    <section id="top" className="bg-[#F4F6F1] pt-14 pb-12 sm:pt-20 sm:pb-16">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <div className="max-w-2xl">
          <h1 className="text-[38px] leading-[1.08] font-bold tracking-[-0.025em] text-[#18201B] sm:text-[54px]">
            <span className="block">{t.line1}</span>
            <span className="block">{t.line2}</span>
            <span className="block">{t.line3}</span>
            <span className="block">{t.line4}</span>
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-[#5C665E] sm:text-[17px]">
            {t.subtext}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a
              href="#demo"
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[#227858] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1B6046]"
            >
              {t.primaryCta}
            </a>
            <a
              href="#evidence"
              className="inline-flex min-h-[44px] items-center rounded-lg border border-[#DDE2DA] bg-white px-5 text-sm font-semibold text-[#18201B] transition-colors hover:border-[#18201B]/35"
            >
              {t.secondaryCta}
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
