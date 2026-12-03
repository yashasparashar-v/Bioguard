import type { Language } from '../types/bioguard'
import { TRANSLATIONS } from '../i18n/translations'

interface EvidenceSectionProps {
  language: Language
}

export function EvidenceSection({ language }: EvidenceSectionProps) {
  const t = TRANSLATIONS[language].evidence

  return (
    <section id="evidence" className="bg-[#F4F6F1] py-10 sm:py-12">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <h2 className="text-2xl font-bold tracking-[-0.02em] text-[#18201B] sm:text-[28px]">
          {t.heading}
        </h2>
        <p className="mt-2 text-sm text-[#5C665E]">{t.subtext}</p>

        {/* 4 Dashed Placeholder Cards (3 + 1 layout matching reference) */}
        <div className="mt-7 grid gap-4 sm:grid-cols-3">
          {t.cards.map((cardText) => (
            <div
              key={cardText}
              className="flex min-h-[112px] items-center justify-center rounded-xl border border-dashed border-[#CED5CB] bg-transparent px-5 py-6 text-center"
            >
              <p className="text-xs leading-relaxed text-[#5C665E]">
                {cardText}
              </p>
            </div>
          ))}
        </div>

        {/* Decision-engine scenarios Table */}
        <div className="mt-10">
          <h3 className="text-base font-bold text-[#18201B]">
            {t.scenariosHeading}
          </h3>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-[13px]">
              <thead>
                <tr className="border-b border-[#DDE2DA] text-[#18201B]">
                  <th className="py-2.5 pr-4 font-semibold">{t.colScenario}</th>
                  <th className="py-2.5 pr-4 font-semibold">{t.colExpected}</th>
                  <th className="py-2.5 font-semibold">{t.colMeasured}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDE2DA]">
                {t.rows.map((row) => (
                  <tr key={row.scenario}>
                    <td className="py-3 pr-4 text-[#18201B]">{row.scenario}</td>
                    <td className="py-3 pr-4 text-[#18201B]">{row.expected}</td>
                    <td className="py-3 text-[#5C665E]">{row.measured}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* From a farmer near Hassan */}
        <div className="mt-10">
          <h3 className="text-base font-bold text-[#18201B]">
            {t.hassanHeading}
          </h3>
          <div className="mt-3 flex min-h-[88px] items-center justify-center rounded-xl border border-dashed border-[#CED5CB] px-5 py-6 text-center">
            <p className="text-xs text-[#5C665E]">{t.hassanPlaceholder}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
