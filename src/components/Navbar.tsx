import type { Language } from '../types/bioguard'
import { TRANSLATIONS } from '../i18n/translations'

export type DashboardView = 'farmer' | 'technician'

interface NavbarProps {
  language: Language
  onToggleLanguage: (lang: Language) => void
  activeView: DashboardView
  onChangeView: (view: DashboardView) => void
}

export function Navbar({
  language,
  onToggleLanguage,
  activeView,
  onChangeView,
}: NavbarProps) {
  const t = TRANSLATIONS[language].nav

  return (
    <header className="sticky top-0 z-50 border-b border-[#DDE2DA]/70 bg-[#F4F6F1]/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-4 sm:px-8">
        <a
          href="#top"
          className="shrink-0 text-sm font-bold tracking-[0.06em] text-[#18201B] uppercase"
        >
          BIOGUARD
        </a>

        <nav
          className="flex items-center gap-2.5 sm:gap-3"
          aria-label="Primary navigation"
        >
          <div
            className="inline-flex items-center rounded-full bg-stone-200/70 p-1"
            role="tablist"
            aria-label={language === 'en' ? 'Dashboard view' : 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ನೋಟ'}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'farmer'}
              onClick={() => onChangeView('farmer')}
              className={`min-h-[28px] rounded-full px-3 text-xs font-medium transition-all duration-200 ${
                activeView === 'farmer'
                  ? 'bg-white text-[#18201B] shadow-sm'
                  : 'text-[#5C665E] hover:text-[#18201B]'
              }`}
            >
              {language === 'en' ? 'Farmer' : 'ರೈತರು'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'technician'}
              onClick={() => onChangeView('technician')}
              className={`min-h-[28px] rounded-full px-3 text-xs font-medium transition-all duration-200 ${
                activeView === 'technician'
                  ? 'bg-white text-[#18201B] shadow-sm'
                  : 'text-[#5C665E] hover:text-[#18201B]'
              }`}
            >
              {language === 'en' ? 'Technician' : 'ತಂತ್ರಜ್ಞರು'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onToggleLanguage(language === 'en' ? 'kn' : 'en')}
            className="inline-flex min-h-[30px] items-center rounded-full border border-[#DDE2DA] bg-white px-3 text-xs font-medium text-[#18201B] transition-colors hover:border-[#18201B]/40"
          >
            {t.langToggleLabel}
          </button>
        </nav>
      </div>
    </header>
  )
}
