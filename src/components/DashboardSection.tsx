import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ChevronDown, ChevronUp, Download, Volume2, VolumeX } from 'lucide-react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type {
  DemoScenarioId,
  EventLogItem,
  Language,
  PhCheck,
  RuleThresholds,
  StoveSession,
} from '../types/bioguard'
import { DEMO_SCENARIOS, SCENARIO_ORDER } from '../data/scenarios'
import {
  DEFAULT_THRESHOLDS,
  evaluateDigesterState,
} from '../engine/ruleEngine'
import { TRANSLATIONS } from '../i18n/translations'
import { DigesterSceneSvg } from './DigesterSceneSvg'

interface DashboardSectionProps {
  language: Language
}

export function DashboardSection({ language }: DashboardSectionProps) {
  const t = TRANSLATIONS[language].demo
  const td = TRANSLATIONS[language].technicianDrawer

  // Default to 'recovery' ("Action needed") to match the reference design out-of-the-box
  const [scenarioId, setScenarioId] = useState<DemoScenarioId>('recovery')
  const [thresholds, setThresholds] =
    useState<RuleThresholds>(DEFAULT_THRESHOLDS)
  const baseScenario = DEMO_SCENARIOS[scenarioId]

  const [flameStatus, setFlameStatus] = useState(baseScenario.flameStatus)
  const [flameWeakHoursAgo, setFlameWeakHoursAgo] = useState(
    baseScenario.flameWeakHoursAgo,
  )
  const [phCheck, setPhCheck] = useState<PhCheck>(baseScenario.phCheck)
  const [events, setEvents] = useState<EventLogItem[]>(baseScenario.events)
  const [stoveSession, setStoveSession] = useState<StoveSession>({
    active: false,
    startedAt: null,
    expiresAt: null,
  })
  const [stoveRemainingSec, setStoveRemainingSec] = useState<number>(0)
  const [lastLogMessage, setLastLogMessage] = useState<string | null>(null)
  const [audioState, setAudioState] = useState<
    'idle' | 'playing' | 'unavailable'
  >('idle')
  const [techDrawerOpen, setTechDrawerOpen] = useState(false)

  // Manual pH form state inside technician drawer
  const [phInput, setPhInput] = useState(baseScenario.phCheck.value.toFixed(1))
  const [dateInput, setDateInput] = useState(
    new Date().toISOString().slice(0, 16),
  )
  const [noteInput, setNoteInput] = useState('')
  const [phError, setPhError] = useState<string | null>(null)
  const [phSaved, setPhSaved] = useState(false)

  const applyScenario = (id: DemoScenarioId) => {
    const next = DEMO_SCENARIOS[id]
    setScenarioId(id)
    setFlameStatus(next.flameStatus)
    setFlameWeakHoursAgo(next.flameWeakHoursAgo)
    setPhCheck(next.phCheck)
    setPhInput(next.phCheck.value.toFixed(1))
    setEvents(next.events)
    setStoveSession({ active: false, startedAt: null, expiresAt: null })
    setStoveRemainingSec(0)
    setLastLogMessage(null)
    setAudioState('idle')
    setPhError(null)
    setPhSaved(false)
  }

  useEffect(() => {
    if (!stoveSession.active || !stoveSession.expiresAt) {
      setStoveRemainingSec(0)
      return
    }
    const tick = () => {
      const rem = Math.max(
        0,
        Math.ceil((stoveSession.expiresAt! - Date.now()) / 1000),
      )
      setStoveRemainingSec(rem)
      if (rem === 0) {
        setStoveSession({ active: false, startedAt: null, expiresAt: null })
      }
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [stoveSession])

  const evaluation = useMemo(
    () =>
      evaluateDigesterState({
        probes: baseScenario.probes,
        pressure: baseScenario.pressure,
        phCheck,
        flameStatus,
        flameWeakHoursAgo,
        stoveSession,
        consecutiveStressWindows: baseScenario.consecutiveStressWindows,
        hadPriorRecovery: baseScenario.hadPriorRecovery,
        postRecoveryHealthyWindows: baseScenario.postRecoveryHealthyWindows,
        thresholds,
      }),
    [
      baseScenario,
      phCheck,
      flameStatus,
      flameWeakHoursAgo,
      stoveSession,
      thresholds,
    ],
  )

  const nowHHMM = () =>
    new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })

  const handlePressFed = () => {
    const stamp = nowHHMM()
    setLastLogMessage(`${t.fedBtn} (${stamp})`)
    setEvents((prev) => [
      ...prev,
      {
        id: `usr-fed-${Date.now()}`,
        timestamp: stamp,
        type: 'feeding_recorded',
        titleEn: `${stamp} Feeding recorded`,
        titleKn: `${stamp} ಆಹಾರ ದಾಖಲಾಗಿದೆ`,
        detailEn: 'FED button pressed',
        detailKn: 'FED ಬಟನ್ ಒತ್ತಲಾಗಿದೆ',
        source: 'user',
      },
    ])
  }

  const handlePressFlameWeak = () => {
    const stamp = nowHHMM()
    setFlameStatus('Weak')
    setFlameWeakHoursAgo(0)
    setStoveSession({ active: false, startedAt: null, expiresAt: null })
    setLastLogMessage(`${t.flameWeakBtn} (${stamp})`)
    setEvents((prev) => [
      ...prev,
      {
        id: `usr-weak-${Date.now()}`,
        timestamp: stamp,
        type: 'stove_recorded',
        titleEn: `${stamp} Flame weak recorded`,
        titleKn: `${stamp} ಕಡಿಮೆ ಜ್ವಾಲೆ ದಾಖಲಾಗಿದೆ`,
        detailEn: 'FLAME WEAK button pressed',
        detailKn: 'FLAME WEAK ಬಟನ್ ಒತ್ತಲಾಗಿದೆ',
        source: 'user',
      },
    ])
  }

  const handlePressStove = () => {
    const stamp = nowHHMM()
    const now = Date.now()
    const durationMs = thresholds.windowMinutesDemo * 60 * 1000
    setFlameStatus('Good')
    setFlameWeakHoursAgo(null)
    setStoveSession({
      active: true,
      startedAt: now,
      expiresAt: now + durationMs,
    })
    setLastLogMessage(`${t.stoveBtn} (${stamp})`)
    setEvents((prev) => [
      ...prev,
      {
        id: `usr-stove-${now}`,
        timestamp: stamp,
        type: 'stove_recorded',
        titleEn: `${stamp} Stove cooking window started`,
        titleKn: `${stamp} ಒಲೆ ಬಳಕೆ ಅವಧಿ ಆರಂಭ`,
        detailEn: 'STOVE button pressed (pressure alarms paused)',
        detailKn: 'STOVE ಬಟನ್ ಒತ್ತಲಾಗಿದೆ',
        source: 'user',
      },
    ])
  }

  const handleListenKannada = async () => {
    try {
      const res = await fetch(baseScenario.audioAssetPath, { method: 'HEAD' })
      const contentType = res.headers.get('content-type') ?? ''
      if (!res.ok || !contentType.startsWith('audio/')) {
        setAudioState('unavailable')
        return
      }
      const audio = new Audio(baseScenario.audioAssetPath)
      audio.onended = () => setAudioState('idle')
      audio.onerror = () => setAudioState('unavailable')
      await audio.play()
      setAudioState('playing')
    } catch {
      setAudioState('unavailable')
    }
  }

  const handlePhSubmit = (e: FormEvent) => {
    e.preventDefault()
    const parsed = Number(phInput)
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 14) {
      setPhError(td.phError)
      setPhSaved(false)
      return
    }
    setPhError(null)
    const val = Number(parsed.toFixed(1))
    setPhCheck({
      value: val,
      recordedAt: dateInput,
      daysAgo: 0,
      note: noteInput.trim() || undefined,
      isDemoSample: false,
    })
    const stamp = nowHHMM()
    setEvents((prev) => [
      ...prev,
      {
        id: `usr-ph-${Date.now()}`,
        timestamp: stamp,
        type: 'ph_entered',
        titleEn: `${stamp} pH ${val.toFixed(1)} entered`,
        titleKn: `${stamp} pH ${val.toFixed(1)} ದಾಖಲಾಗಿದೆ`,
        detailEn: noteInput.trim() || 'Manual technician measurement',
        detailKn: noteInput.trim() || 'ತಂತ್ರಜ್ಞರ pH ಅಳತೆ',
        source: 'user',
      },
    ])
    setPhSaved(true)
    setNoteInput('')
  }

  const handleExportCsv = () => {
    const lines = [
      'Section,Key,Value,Unit,Timestamp,Source',
      `State,InternalState,${evaluation.technicianState},state,${nowHHMM()},RuleEngine`,
      `State,FarmerLight,${evaluation.farmerStatus},light,${nowHHMM()},RuleEngine`,
      ...baseScenario.probes.map(
        (p) =>
          `Probe,${p.labelEn},${p.valueC.toFixed(1)},degC,${p.timestamp},Demo(${scenarioId})`,
      ),
      `Pressure,Current,${baseScenario.pressure.currentKpa.toFixed(2)},kPa,${baseScenario.pressure.timestamp},Demo(${scenarioId})`,
      `Pressure,TaredBaseline,${baseScenario.pressure.taredBaselineKpa.toFixed(2)},kPa,${baseScenario.pressure.timestamp},Demo(${scenarioId})`,
      `pH,Latest,${phCheck.value.toFixed(1)},pH,${phCheck.recordedAt},${phCheck.isDemoSample ? 'Demo' : 'User'}`,
      ...events.map(
        (ev) =>
          `Event,"${ev.titleEn.replace(/"/g, '""')}","${ev.detailEn.replace(/"/g, '""')}",event,${ev.timestamp},${ev.source}`,
      ),
    ]
    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `bioguard-${scenarioId}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const isGreen = evaluation.farmerStatus === 'GREEN'
  const isYellow = evaluation.farmerStatus === 'YELLOW'
  const isRed = evaluation.farmerStatus === 'RED'

  const deltaKpa = Number(
    (
      baseScenario.pressure.currentKpa - baseScenario.pressure.taredBaselineKpa
    ).toFixed(2),
  )

  return (
    <section id="demo" className="bg-[#F4F6F1] pt-4 pb-14 sm:pb-16">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        {/* Heading + Subtext */}
        <h2 className="text-2xl font-bold tracking-[-0.02em] text-[#18201B] sm:text-[28px]">
          {t.heading}
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#5C665E]">
          {t.subtext}
        </p>

        {/* Scenario Pill Buttons */}
        <div
          className="mt-5 flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Demo scenarios"
        >
          {SCENARIO_ORDER.map((id) => {
            const sc = DEMO_SCENARIOS[id]
            const active = scenarioId === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => applyScenario(id)}
                aria-pressed={active}
                className={`min-h-[36px] rounded-full border px-4 text-xs font-medium transition-colors sm:text-[13px] ${
                  active
                    ? 'border-[#18201B] bg-[#18201B] text-white'
                    : 'border-[#DDE2DA] bg-white text-[#18201B] hover:border-[#18201B]/40'
                }`}
              >
                {language === 'en' ? sc.nameEn : sc.nameKn}
              </button>
            )
          })}
        </div>

        {/* Interactive Cross-Section SVG Scene */}
        <div className="mt-6">
          <DigesterSceneSvg
            language={language}
            evaluation={evaluation}
            probes={baseScenario.probes}
            flameStatus={flameStatus}
          />
        </div>

        {/* 3-Card Diagnostic Row: Farmer box | Why? (technician view) | Event timeline */}
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {/* Card 1: Farmer box */}
          <div className="rounded-xl border border-[#DDE2DA] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#18201B]">
                {t.farmerBoxTitle}
              </h3>
              <button
                type="button"
                onClick={handleListenKannada}
                title={t.listenKannada}
                className="inline-flex items-center gap-1 rounded-md border border-[#DDE2DA] bg-[#F4F6F1] px-2 py-1 text-[11px] font-medium text-[#5C665E] hover:text-[#18201B]"
              >
                {audioState === 'unavailable' ? (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {audioState === 'playing'
                    ? t.audioPlaying
                    : t.listenKannada}
                </span>
              </button>
            </div>

            {/* 3 LED lights */}
            <div className="mt-4 flex items-center gap-3" aria-hidden="true">
              <span
                className={`h-8 w-8 rounded-full transition-all ${
                  isGreen
                    ? 'bg-[#2E8B63] ring-4 ring-[#2E8B63]/20'
                    : 'bg-[#DCECE3]'
                }`}
              />
              <span
                className={`h-8 w-8 rounded-full transition-all ${
                  isYellow
                    ? 'bg-[#E5A922] ring-4 ring-[#E5A922]/25'
                    : 'bg-[#F5EED8]'
                }`}
              />
              <span
                className={`h-8 w-8 rounded-full transition-all ${
                  isRed
                    ? 'bg-[#D95B43] ring-4 ring-[#D95B43]/25'
                    : 'bg-[#F2D9D2]'
                }`}
              />
            </div>

            <p className="mt-4 text-[11px] font-bold tracking-[0.08em] text-[#18201B] uppercase">
              {t.actionLabel}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#18201B]">
              {language === 'en' ? evaluation.actionEn : evaluation.actionKn}
            </p>

            {audioState === 'unavailable' && (
              <p className="mt-2 text-[11px] text-[#5C665E]">
                {t.audioUnavailable}
              </p>
            )}
          </div>

          {/* Card 2: Why? (technician view) */}
          <div className="rounded-xl border border-[#DDE2DA] bg-white p-5">
            <h3 className="text-sm font-semibold text-[#18201B]">
              {t.whyTitle}
            </h3>
            <p className="mt-2 text-xs text-[#5C665E]">
              {t.internalStateLabel}
            </p>
            <p className="mt-0.5 text-lg font-bold text-[#18201B]">
              {evaluation.technicianState}
            </p>

            {evaluation.firedSignals.length === 0 ? (
              <p className="mt-2.5 text-xs leading-relaxed text-[#5C665E]">
                {t.noWarningSignals}
              </p>
            ) : (
              <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#18201B]">
                {evaluation.firedSignals.map((sig) => (
                  <li key={sig.code}>
                    {language === 'en' ? sig.labelEn : sig.labelKn}
                  </li>
                ))}
                {baseScenario.consecutiveStressWindows >= 2 &&
                  evaluation.technicianState === 'Recovery' && (
                    <li>{t.signalsPersistedNote}</li>
                  )}
              </ul>
            )}
          </div>

          {/* Card 3: Event timeline */}
          <div className="rounded-xl border border-[#DDE2DA] bg-white p-5">
            <h3 className="text-sm font-semibold text-[#18201B]">
              {t.timelineTitle}
            </h3>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#18201B]">
              {events.map((evt) => (
                <li key={evt.id}>
                  {language === 'en' ? evt.titleEn : evt.titleKn}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* "The farmer sees a light, not a chart" Section */}
        <div className="mt-12">
          <h3 className="text-xl font-bold tracking-[-0.015em] text-[#18201B] sm:text-2xl">
            {t.lightSectionTitle}
          </h3>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div className="flex items-center gap-3.5 rounded-xl border border-[#DDE2DA] bg-white px-5 py-4">
              <span
                className="h-7 w-7 shrink-0 rounded-full bg-[#2E8B63]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-[#18201B]">
                  {t.lights.normalTitle}
                </p>
                <p className="text-xs text-[#5C665E]">{t.lights.normalDesc}</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 rounded-xl border border-[#DDE2DA] bg-white px-5 py-4">
              <span
                className="h-7 w-7 shrink-0 rounded-full bg-[#E5A922]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-[#18201B]">
                  {t.lights.checkTitle}
                </p>
                <p className="text-xs text-[#5C665E]">{t.lights.checkDesc}</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 rounded-xl border border-[#DDE2DA] bg-white px-5 py-4">
              <span
                className="h-7 w-7 shrink-0 rounded-full bg-[#D95B43]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-[#18201B]">
                  {t.lights.actionTitle}
                </p>
                <p className="text-xs text-[#5C665E]">{t.lights.actionDesc}</p>
              </div>
            </div>
          </div>

          {/* Caption + Interactive Hardware Buttons & Technician Drawer Toggle */}
          <div className="mt-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <p className="text-xs text-[#5C665E]">{t.threeButtonsCaption}</p>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handlePressFed}
                className="min-h-[30px] rounded-md border border-[#DDE2DA] bg-white px-2.5 text-[11px] font-semibold text-[#18201B] hover:border-[#18201B]/40"
              >
                {t.fedBtn}
              </button>
              <button
                type="button"
                onClick={handlePressFlameWeak}
                className="min-h-[30px] rounded-md border border-[#DDE2DA] bg-white px-2.5 text-[11px] font-semibold text-[#18201B] hover:border-[#D95B43]"
              >
                {t.flameWeakBtn}
              </button>
              <button
                type="button"
                onClick={handlePressStove}
                className="min-h-[30px] rounded-md border border-[#DDE2DA] bg-white px-2.5 text-[11px] font-semibold text-[#18201B] hover:border-[#2E8B63]"
              >
                {t.stoveBtn}
              </button>
              <button
                type="button"
                onClick={() => applyScenario(scenarioId)}
                className="min-h-[30px] rounded-md px-2 text-[11px] font-medium text-[#5C665E] hover:text-[#18201B]"
              >
                {t.resetBtn}
              </button>
            </div>
          </div>

          {(lastLogMessage ||
            (stoveSession.active && stoveRemainingSec > 0)) && (
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#227858]">
              {lastLogMessage && (
                <span>
                  {t.loggedNotice} {lastLogMessage}
                </span>
              )}
              {stoveSession.active && stoveRemainingSec > 0 && (
                <span className="font-mono">
                  {t.stoveSuppressed}{' '}
                  {Math.floor(stoveRemainingSec / 60)}:
                  {String(stoveRemainingSec % 60).padStart(2, '0')}
                </span>
              )}
            </div>
          )}

          {/* Optional Collapsible Technician Drawer */}
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setTechDrawerOpen((prev) => !prev)}
              aria-expanded={techDrawerOpen}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C665E] underline-offset-4 hover:text-[#18201B] hover:underline"
            >
              <span>
                {techDrawerOpen ? t.closeTechDrawer : t.openTechDrawer}
              </span>
              {techDrawerOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            {techDrawerOpen && (
              <div className="mt-4 space-y-5 rounded-xl border border-[#DDE2DA] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#18201B]">
                    {td.probesTitle}
                  </p>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#DDE2DA] bg-[#F4F6F1] px-3 text-xs font-semibold text-[#18201B] hover:border-[#18201B]/40"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    {td.exportCsv}
                  </button>
                </div>

                {/* 4 Probes + Pressure */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {baseScenario.probes.map((probe) => (
                    <div
                      key={probe.id}
                      className="rounded-lg border border-[#DDE2DA] bg-[#F4F6F1] p-3"
                    >
                      <p className="text-[11px] text-[#5C665E]">
                        {language === 'en' ? probe.labelEn : probe.labelKn}
                      </p>
                      <p className="mt-1 font-mono text-lg font-semibold text-[#18201B]">
                        {probe.valueC.toFixed(1)} °C
                      </p>
                    </div>
                  ))}
                  <div className="rounded-lg border border-[#DDE2DA] bg-[#F4F6F1] p-3">
                    <p className="text-[11px] text-[#5C665E]">
                      {td.pressureTitle}
                    </p>
                    <p className="mt-1 font-mono text-lg font-semibold text-[#18201B]">
                      {baseScenario.pressure.currentKpa.toFixed(2)} kPa
                    </p>
                    <p className="font-mono text-[11px] text-[#5C665E]">
                      {td.deltaLabel}{' '}
                      {deltaKpa >= 0 ? `+${deltaKpa}` : deltaKpa} kPa
                    </p>
                  </div>
                </div>

                {/* 24h Illustrative Graph + Manual pH Entry */}
                <div className="grid gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-7">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-[#18201B]">
                        {td.chartTitle}
                      </p>
                      <span className="rounded border border-[#DDE2DA] px-2 py-0.5 text-[10px] font-semibold text-[#5C665E]">
                        {td.chartBadge}
                      </span>
                    </div>
                    <div className="mt-3 h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={baseScenario.temperatureSeries}
                          margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                        >
                          <CartesianGrid
                            stroke="#DDE2DA"
                            strokeDasharray="3 3"
                          />
                          <XAxis
                            dataKey="timeLabel"
                            tick={{ fontSize: 11, fill: '#5C665E' }}
                          />
                          <YAxis
                            domain={[10, 36]}
                            unit="°C"
                            tick={{ fontSize: 11, fill: '#5C665E' }}
                          />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: '11px' }} />
                          <Line
                            type="monotone"
                            dataKey="slurryC"
                            name="Slurry °C"
                            stroke="#227858"
                            strokeWidth={2}
                          />
                          <Line
                            type="monotone"
                            dataKey="outsideC"
                            name="Outside °C"
                            stroke="#5C665E"
                            strokeWidth={1.5}
                            strokeDasharray="4 4"
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <form
                    onSubmit={handlePhSubmit}
                    className="space-y-3 rounded-lg border border-[#DDE2DA] bg-[#F4F6F1] p-4 lg:col-span-5"
                    noValidate
                  >
                    <p className="text-xs font-semibold text-[#18201B]">
                      {td.phFormTitle}
                    </p>
                    <p className="text-[11px] text-[#5C665E]">
                      {td.phBandNote}
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="tech-ph"
                          className="block text-[11px] text-[#5C665E]"
                        >
                          {td.phValueLabel}
                        </label>
                        <input
                          id="tech-ph"
                          type="number"
                          step="0.1"
                          min="0"
                          max="14"
                          value={phInput}
                          onChange={(e) => {
                            setPhInput(e.target.value)
                            setPhSaved(false)
                          }}
                          className="mt-1 min-h-[36px] w-full rounded-md border border-[#DDE2DA] bg-white px-2.5 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="tech-ph-date"
                          className="block text-[11px] text-[#5C665E]"
                        >
                          {td.phDateLabel}
                        </label>
                        <input
                          id="tech-ph-date"
                          type="datetime-local"
                          value={dateInput}
                          onChange={(e) => setDateInput(e.target.value)}
                          className="mt-1 min-h-[36px] w-full rounded-md border border-[#DDE2DA] bg-white px-2 text-xs"
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="tech-ph-note"
                        className="block text-[11px] text-[#5C665E]"
                      >
                        {td.phNoteLabel}
                      </label>
                      <input
                        id="tech-ph-note"
                        type="text"
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        className="mt-1 min-h-[36px] w-full rounded-md border border-[#DDE2DA] bg-white px-2.5 text-xs"
                      />
                    </div>
                    {phError && (
                      <p className="text-xs text-[#D95B43]">{phError}</p>
                    )}
                    {phSaved && (
                      <p className="text-xs text-[#227858]">{td.phSaved}</p>
                    )}
                    <button
                      type="submit"
                      className="min-h-[36px] rounded-md bg-[#227858] px-3.5 text-xs font-semibold text-white hover:bg-[#1B6046]"
                    >
                      {td.phSubmit}
                    </button>
                  </form>
                </div>

                {/* Configurable Starting Thresholds */}
                <div className="border-t border-[#DDE2DA] pt-4">
                  <p className="text-xs font-semibold text-[#18201B]">
                    {td.thresholdsTitle}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C665E]">
                    {td.thresholdsNote}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                    <label className="text-[11px] text-[#5C665E]">
                      Temp drop (°C)
                      <input
                        type="number"
                        step="0.1"
                        value={thresholds.tempDropThresholdC}
                        onChange={(e) =>
                          setThresholds({
                            ...thresholds,
                            tempDropThresholdC: Number(e.target.value) || 1.0,
                          })
                        }
                        className="mt-1 block min-h-[34px] w-full rounded border border-[#DDE2DA] bg-[#F4F6F1] px-2 font-mono text-xs text-[#18201B]"
                      />
                    </label>
                    <label className="text-[11px] text-[#5C665E]">
                      Low temp (°C)
                      <input
                        type="number"
                        step="0.5"
                        value={thresholds.lowTempThresholdC}
                        onChange={(e) =>
                          setThresholds({
                            ...thresholds,
                            lowTempThresholdC: Number(e.target.value) || 28.0,
                          })
                        }
                        className="mt-1 block min-h-[34px] w-full rounded border border-[#DDE2DA] bg-[#F4F6F1] px-2 font-mono text-xs text-[#18201B]"
                      />
                    </label>
                    <label className="text-[11px] text-[#5C665E]">
                      Pressure drop (kPa)
                      <input
                        type="number"
                        step="0.05"
                        value={thresholds.pressureDropThresholdKpa}
                        onChange={(e) =>
                          setThresholds({
                            ...thresholds,
                            pressureDropThresholdKpa:
                              Number(e.target.value) || 0.3,
                          })
                        }
                        className="mt-1 block min-h-[34px] w-full rounded border border-[#DDE2DA] bg-[#F4F6F1] px-2 font-mono text-xs text-[#18201B]"
                      />
                    </label>
                    <label className="text-[11px] text-[#5C665E]">
                      pH min
                      <input
                        type="number"
                        step="0.1"
                        value={thresholds.phMin}
                        onChange={(e) =>
                          setThresholds({
                            ...thresholds,
                            phMin: Number(e.target.value) || 6.8,
                          })
                        }
                        className="mt-1 block min-h-[34px] w-full rounded border border-[#DDE2DA] bg-[#F4F6F1] px-2 font-mono text-xs text-[#18201B]"
                      />
                    </label>
                    <label className="text-[11px] text-[#5C665E]">
                      pH max
                      <input
                        type="number"
                        step="0.1"
                        value={thresholds.phMax}
                        onChange={(e) =>
                          setThresholds({
                            ...thresholds,
                            phMax: Number(e.target.value) || 7.4,
                          })
                        }
                        className="mt-1 block min-h-[34px] w-full rounded border border-[#DDE2DA] bg-[#F4F6F1] px-2 font-mono text-xs text-[#18201B]"
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
