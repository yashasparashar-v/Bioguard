import type { Language } from '../types/bioguard'
import { TRANSLATIONS } from '../i18n/translations'

interface NavbarProps {
  language: Language
  onToggleLanguage: (lang: Language) => void
}

export function Navbar({ language, onToggleLanguage }: NavbarProps) {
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
          className="flex items-center"
          aria-label="Primary navigation"
        >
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
