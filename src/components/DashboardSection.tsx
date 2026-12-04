import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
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
  PressureReading,
  RuleThresholds,
  StoveSession,
  TechnicianState,
  TemperatureProbe,
} from '../types/bioguard'
import {
  DIRECT_ESP32_URL,
  ESP32_HOST_LABEL,
  type TelemetryReading,
} from '../data/hardwareAdapter'
import { DEMO_SCENARIOS, SCENARIO_ORDER } from '../data/scenarios'
import {
  DEFAULT_THRESHOLDS,
  evaluateDigesterState,
  evaluateLiveHardwareReading,
} from '../engine/ruleEngine'
import { TRANSLATIONS } from '../i18n/translations'
import { DigesterSceneSvg, type LedColor } from './DigesterSceneSvg'

interface DashboardSectionProps {
  language: Language
  liveHardwareMode: boolean
  liveReading: TelemetryReading | null
  esp32Url?: string
  onChangeEsp32Url?: (url: string) => void
  onToggleLiveHardware: () => void
  onExitLiveHardware: () => void
}

function toLocalDateTimeInputValue(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function csvEscape(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

type EditableThresholdKey =
  | 'tempDropThresholdC'
  | 'lowTempThresholdC'
  | 'pressureDropThresholdKpa'
  | 'phMin'
  | 'phMax'

interface ThresholdDrafts {
  tempDropThresholdC: string
  lowTempThresholdC: string
  pressureDropThresholdKpa: string
  phMin: string
  phMax: string
}

function thresholdsToDrafts(t: RuleThresholds): ThresholdDrafts {
  return {
    tempDropThresholdC: String(t.tempDropThresholdC),
    lowTempThresholdC: String(t.lowTempThresholdC),
    pressureDropThresholdKpa: String(t.pressureDropThresholdKpa),
    phMin: String(t.phMin),
    phMax: String(t.phMax),
  }
}

export function DashboardSection({
  language,
  liveHardwareMode,
  liveReading,
  esp32Url = DIRECT_ESP32_URL,
  onChangeEsp32Url,
  onToggleLiveHardware,
  onExitLiveHardware,
}: DashboardSectionProps) {
  const t = TRANSLATIONS[language].demo
  const td = TRANSLATIONS[language].technicianDrawer

  // Default to 'recovery' ("Action needed") to match the reference design out-of-the-box
  const [scenarioId, setScenarioId] = useState<DemoScenarioId>('recovery')
  const previousLiveStateRef = useRef<TechnicianState | null>(null)
  const [thresholds, setThresholds] =
    useState<RuleThresholds>(DEFAULT_THRESHOLDS)
  const [thresholdDrafts, setThresholdDrafts] = useState<ThresholdDrafts>(() =>
    thresholdsToDrafts(DEFAULT_THRESHOLDS),
  )
  const baseScenario = DEMO_SCENARIOS[scenarioId]

  const [flameStatus, setFlameStatus] = useState(
    liveHardwareMode ? 'Good' : baseScenario.flameStatus,
  )
  const [flameWeakHoursAgo, setFlameWeakHoursAgo] = useState(
    liveHardwareMode ? null : baseScenario.flameWeakHoursAgo,
  )
  const [phCheck, setPhCheck] = useState<PhCheck>(baseScenario.phCheck)
  const [events, setEvents] = useState<EventLogItem[]>(
    liveHardwareMode ? [] : baseScenario.events,
  )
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
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [techDrawerOpen, setTechDrawerOpen] = useState(false)
  const [demoPresetsOpen, setDemoPresetsOpen] = useState(false)
  const [hypotheticalTankOverride, setHypotheticalTankOverride] = useState<
    number | null
  >(null)

  // Manual pH form state inside technician drawer
  const [phInput, setPhInput] = useState(baseScenario.phCheck.value.toFixed(1))
  const [dateInput, setDateInput] = useState(() => toLocalDateTimeInputValue())
  const [noteInput, setNoteInput] = useState('')
  const [phError, setPhError] = useState<string | null>(null)
  const [phSaved, setPhSaved] = useState(false)

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
      audioRef.current = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
  }

  useEffect(() => {
    return () => {
      stopAudio()
    }
  }, [])

  const applyScenario = (id: DemoScenarioId) => {
    stopAudio()
    const next = DEMO_SCENARIOS[id]
    onExitLiveHardware()
    previousLiveStateRef.current = null
    setScenarioId(id)
    setFlameStatus(next.flameStatus)
    setFlameWeakHoursAgo(next.flameWeakHoursAgo)
    setPhCheck(next.phCheck)
    setPhInput(next.phCheck.value.toFixed(1))
    setDateInput(toLocalDateTimeInputValue())
    setEvents(next.events)
    setStoveSession({ active: false, startedAt: null, expiresAt: null })
    setStoveRemainingSec(0)
    setLastLogMessage(null)
    setAudioState('idle')
    setPhError(null)
    setPhSaved(false)
  }

  const toggleLiveHardware = () => {
    if (liveHardwareMode) {
      applyScenario(scenarioId)
      return
    }
    stopAudio()
    previousLiveStateRef.current = null
    onToggleLiveHardware()
    setFlameStatus('Good')
    setFlameWeakHoursAgo(null)
    setStoveSession({ active: false, startedAt: null, expiresAt: null })
    setLastLogMessage(null)
    setAudioState('idle')
    setEvents([])
  }

  useEffect(() => {
    if (!liveHardwareMode || !liveReading) return

    const nextEval = evaluateLiveHardwareReading({
      reading: liveReading,
      previousState: previousLiveStateRef.current,
      stoveSession,
      phCheck: phCheck.isDemoSample ? undefined : phCheck,
      thresholds,
    })

    if (previousLiveStateRef.current !== nextEval.technicianState) {
      const prevLabel = previousLiveStateRef.current
      previousLiveStateRef.current = nextEval.technicianState
      const sourceTag =
        liveReading.source === 'hardware' ? 'ESP32' : 'Simulator'
      setEvents((prev) => [
        ...prev,
        {
          id: `live-${liveReading.receivedAtMs}`,
          timestamp: liveReading.timestamp,
          type: 'state_changed',
          titleEn: `${liveReading.timestamp} ${prevLabel ? `${prevLabel} → ` : ''}${nextEval.technicianState} (${liveReading.slurryTempC.toFixed(1)}°C, ${liveReading.gasPressure})`,
          titleKn: `${liveReading.timestamp} ${nextEval.statusHeadlineKn} (${liveReading.slurryTempC.toFixed(1)}°C, ${liveReading.gasPressure})`,
          detailEn: `${sourceTag}: ${nextEval.whyEn}`,
          detailKn: `${sourceTag}: ${nextEval.whyKn}`,
          source: 'engine',
        },
      ])
    }
  }, [liveHardwareMode, liveReading, stoveSession, phCheck, thresholds])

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

  const activeProbes: TemperatureProbe[] = useMemo(() => {
    if (!liveHardwareMode || !liveReading) return baseScenario.probes
    return [
      {
        id: 'slurry_core',
        labelEn: 'Probe 1 · Slurry Core',
        labelKn: 'ಪ್ರೋಬ್ 1 · ಸ್ಲರಿ ಒಳಭಾಗ',
        valueC: liveReading.slurryTempC,
        previousWindowC: liveReading.previousSlurryTempC,
        timestamp: liveReading.timestamp,
      },
      ...baseScenario.probes.slice(1),
    ]
  }, [liveHardwareMode, liveReading, baseScenario.probes])

  const activePressure: PressureReading = useMemo(() => {
    if (!liveHardwareMode || !liveReading) return baseScenario.pressure
    return {
      currentKpa: liveReading.pressureKpa,
      taredBaselineKpa: liveReading.taredBaselineKpa,
      previousWindowDeltaKpa: Number(
        (liveReading.pressureKpa - liveReading.taredBaselineKpa).toFixed(2),
      ),
      timestamp: liveReading.timestamp,
    }
  }, [liveHardwareMode, liveReading, baseScenario.pressure])

  const activeGasTankLevelPct = useMemo(() => {
    if (hypotheticalTankOverride !== null) return hypotheticalTankOverride
    if (!liveHardwareMode || !liveReading) return baseScenario.gasTankLevelPct
    if (typeof liveReading.gasTankLevelPct === 'number') {
      return liveReading.gasTankLevelPct
    }
    return liveReading.gasPressure === 'LOW' ? 25 : 65
  }, [
    hypotheticalTankOverride,
    liveHardwareMode,
    liveReading,
    baseScenario.gasTankLevelPct,
  ])

  const evaluation = useMemo(() => {
    if (liveHardwareMode && liveReading) {
      return evaluateLiveHardwareReading({
        reading: {
          ...liveReading,
          slurryTempC: liveReading.rawSlurryTempC,
        },
        previousState: previousLiveStateRef.current,
        stoveSession,
        phCheck: phCheck.isDemoSample ? undefined : phCheck,
        thresholds,
      })
    }
    return evaluateDigesterState({
      probes: baseScenario.probes,
      pressure: baseScenario.pressure,
      gasTankLevelPct: baseScenario.gasTankLevelPct,
      phCheck,
      flameStatus,
      flameWeakHoursAgo,
      stoveSession,
      consecutiveStressWindows: baseScenario.consecutiveStressWindows,
      hadPriorRecovery: baseScenario.hadPriorRecovery,
      postRecoveryHealthyWindows: baseScenario.postRecoveryHealthyWindows,
      thresholds,
    })
  }, [
    liveHardwareMode,
    liveReading,
    baseScenario,
    phCheck,
    flameStatus,
    flameWeakHoursAgo,
    stoveSession,
    thresholds,
  ])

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

  const getCandidateAudioPaths = (): string[] => {
    const primary = evaluation.audioAssetPath || baseScenario.audioAssetPath
    const stateFallbacks: Record<TechnicianState, string[]> = {
      Healthy: ['/audio/kn-healthy.mp3', '/audio/normal.mp3'],
      'Recovery Verified': [
        '/audio/kn-recovery-verified.mp3',
        '/audio/kn-healthy.mp3',
        '/audio/normal.mp3',
      ],
      Watch: ['/audio/kn-watch.mp3', '/audio/cold.mp3'],
      Investigate: ['/audio/kn-investigate.mp3', '/audio/cold.mp3'],
      Recovery: ['/audio/kn-recovery.mp3', '/audio/action_needed.mp3'],
    }
    const candidates = [
      primary,
      ...(stateFallbacks[evaluation.technicianState] ?? []),
      '/audio/kn-healthy.mp3',
    ].filter(Boolean)
    return Array.from(new Set(candidates))
  }

  const speakKannadaFallback = (): boolean => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return false
    }
    try {
      window.speechSynthesis.cancel()
      const voices = window.speechSynthesis.getVoices()
      const kannadaVoice = voices.find((v) =>
        v.lang.toLowerCase().startsWith('kn'),
      )
      const textKn = `${evaluation.actionKn} ${evaluation.whyKn}`.trim()
      const utterance = new SpeechSynthesisUtterance(textKn)
      if (kannadaVoice) {
        utterance.voice = kannadaVoice
      }
      utterance.lang = kannadaVoice?.lang || 'kn-IN'
      utterance.rate = 0.85
      utterance.onend = () => setAudioState('idle')
      utterance.onerror = () => setAudioState('unavailable')
      setAudioState('playing')
      window.speechSynthesis.speak(utterance)
      return true
    } catch {
      return false
    }
  }

  const handleListenKannada = async () => {
    if (audioState === 'playing') {
      stopAudio()
      setAudioState('idle')
      return
    }
    stopAudio()

    const candidates = getCandidateAudioPaths()
    for (const audioPath of candidates) {
      try {
        const res = await fetch(audioPath, { method: 'HEAD' })
        const contentType = res.headers.get('content-type') ?? ''
        if (!res.ok || !contentType.startsWith('audio/')) {
          continue
        }

        const audio = new Audio(audioPath)
        audio.pause()
        audio.currentTime = 0
        audio.playbackRate = 0.9
        audioRef.current = audio

        const started = await new Promise<boolean>((resolve) => {
          audio.onended = () => {
            audioRef.current = null
            setAudioState('idle')
          }
          audio.onerror = () => {
            audioRef.current = null
            resolve(false)
          }
          audio
            .play()
            .then(() => resolve(true))
            .catch(() => {
              audioRef.current = null
              resolve(false)
            })
        })

        if (started) {
          setAudioState('playing')
          return
        }
      } catch {
        // Try next candidate MP3 or fall back to Web Speech API
      }
    }

    if (!speakKannadaFallback()) {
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
    const recordedAt = dateInput.trim() || toLocalDateTimeInputValue()
    setPhCheck({
      value: val,
      recordedAt,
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
      ...activeProbes.map(
        (p) =>
          `Probe,${p.labelEn},${p.valueC.toFixed(1)},degC,${p.timestamp},${liveHardwareMode ? 'LiveHardware' : `Demo(${scenarioId})`}`,
      ),
      `Pressure,Current,${activePressure.currentKpa.toFixed(2)},kPa,${activePressure.timestamp},${liveHardwareMode ? 'LiveHardware' : `Demo(${scenarioId})`}`,
      `Pressure,TaredBaseline,${activePressure.taredBaselineKpa.toFixed(2)},kPa,${activePressure.timestamp},${liveHardwareMode ? 'LiveHardware' : `Demo(${scenarioId})`}`,
      `pH,Latest,${phCheck.value.toFixed(1)},pH,${phCheck.recordedAt},${phCheck.isDemoSample ? 'Demo' : 'User'}`,
      ...events.map(
        (ev) =>
          `Event,${csvEscape(ev.titleEn)},${csvEscape(ev.detailEn)},event,${ev.timestamp},${ev.source}`,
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

  const ledColor: LedColor = evaluation.ledColor
  const isGreen = ledColor === 'green'
  const isYellow = ledColor === 'yellow'
  const isRed = ledColor === 'red'
  const effectiveFlameStatus =
    liveHardwareMode && liveReading
      ? isRed || evaluation.gasAvailability === 'LOW'
        ? 'Weak'
        : 'Good'
      : flameStatus

  const deltaKpa = Number(
    (activePressure.currentKpa - activePressure.taredBaselineKpa).toFixed(2),
  )

  const coreProbe = activeProbes[0]
  const liveTempC =
    liveHardwareMode && liveReading
      ? liveReading.rawSlurryTempC
      : coreProbe.valueC
  const coreTempDelta = Number(
    (liveTempC - coreProbe.previousWindowC).toFixed(1),
  )

  const tempBadge =
    liveTempC > 35
      ? {
          label: t.currentReadings.tempWarm,
          className: 'bg-[#E5A922]/15 text-[#9A6B06]',
        }
      : liveTempC <= 25.0
        ? {
            label: t.currentReadings.tempLow,
            className: 'bg-[#D95B43]/12 text-[#B8412B]',
          }
        : liveTempC <= 27.0
          ? {
              label: t.currentReadings.tempLow,
              className: 'bg-[#E5A922]/15 text-[#9A6B06]',
            }
          : coreTempDelta <= -thresholds.tempDropThresholdC
            ? {
                label: t.currentReadings.tempDropping,
                className: 'bg-[#E5A922]/15 text-[#9A6B06]',
              }
            : {
                label: t.currentReadings.tempNormal,
                className: 'bg-[#2E8B63]/12 text-[#1E6B4B]',
              }

  const isPressureLow = evaluation.gasAvailability === 'LOW'
  const isStoveActive = evaluation.gasAvailability === 'STOVE_USE'
  const liveMqAdc =
    liveHardwareMode && liveReading
      ? liveReading.rawMqAdc
      : Math.round(520 + (baseScenario.gasTankLevelPct / 100) * 2600)
  const gasSensorValue = `${liveMqAdc} ADC`
  const pressureBadge = isPressureLow
    ? {
        label: t.currentReadings.pressureLow,
        className: isRed
          ? 'bg-[#D95B43]/12 text-[#B8412B]'
          : 'bg-[#E5A922]/15 text-[#9A6B06]',
      }
    : isStoveActive
      ? {
          label: t.currentReadings.pressureStoveActive,
          className: 'bg-[#E5A922]/15 text-[#9A6B06]',
        }
      : {
          label: t.currentReadings.pressureOk,
          className: 'bg-[#2E8B63]/12 text-[#1E6B4B]',
        }

  const clampedGasPct = Math.max(
    0,
    Math.min(100, Math.round(activeGasTankLevelPct)),
  )
  const gasMinutes = Math.round(clampedGasPct * 0.9)
  const tankBadge =
    clampedGasPct < 20
      ? {
          label: t.currentReadings.tankLow,
          className: 'bg-[#D95B43]/12 text-[#B8412B]',
        }
      : clampedGasPct < 40
        ? {
            label: t.currentReadings.tankModerate,
            className: 'bg-[#E5A922]/15 text-[#9A6B06]',
          }
        : {
            label: t.currentReadings.tankGood,
            className: 'bg-[#2E8B63]/12 text-[#1E6B4B]',
          }

  const readingRows = [
    {
      id: 'warmth',
      label: t.currentReadings.warmthLabel,
      value: `${liveTempC.toFixed(1)} °C`,
      badge: tempBadge,
    },
    {
      id: 'pressure',
      label: t.currentReadings.pressureLabel,
      value: gasSensorValue,
      badge: pressureBadge,
    },
    {
      id: 'tank',
      label: t.currentReadings.gasInTankLabel,
      value: `${clampedGasPct}% (~${gasMinutes} ${t.currentReadings.minutesShort})`,
      badge: tankBadge,
    },
  ]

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

        {/* Segmented Control Bar: Live Hardware Primary + Collapsible Demo Presets when Offline */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-full bg-stone-200/70 p-1.5"
            role="group"
            aria-label="Demo scenarios"
          >
            <button
              type="button"
              onClick={toggleLiveHardware}
              aria-pressed={liveHardwareMode}
              className={`inline-flex min-h-[36px] items-center gap-2 rounded-full px-4 text-xs font-medium transition-all duration-200 sm:text-[13px] ${
                liveHardwareMode
                  ? 'bg-white text-[#18201B] shadow-sm'
                  : 'text-[#5C665E] hover:bg-white/50 hover:text-[#18201B]'
              }`}
            >
              <span className="relative flex h-2 w-2" aria-hidden="true">
                {liveHardwareMode && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2E8B63] opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full transition-colors duration-200 ${
                    liveHardwareMode ? 'bg-[#2E8B63]' : 'bg-[#2E8B63]/60'
                  }`}
                />
              </span>
              {language === 'en' ? 'Live Hardware' : 'ಲೈವ್ ಹಾರ್ಡ್‌ವೇರ್'}
            </button>

            {liveReading?.source !== 'hardware' && (
              <>
                <button
                  type="button"
                  onClick={() => setDemoPresetsOpen((prev) => !prev)}
                  aria-expanded={demoPresetsOpen}
                  className={`min-h-[36px] rounded-full px-3.5 text-xs font-medium transition-all duration-200 sm:text-[13px] ${
                    demoPresetsOpen || !liveHardwareMode
                      ? 'text-[#18201B] hover:bg-white/50'
                      : 'text-[#5C665E] hover:bg-white/50 hover:text-[#18201B]'
                  }`}
                >
                  {language === 'en' ? 'Demo Presets' : 'ಡೆಮೊ ಸನ್ನಿವೇಶಗಳು'}
                </button>

                {(demoPresetsOpen || !liveHardwareMode) &&
                  SCENARIO_ORDER.map((id) => {
                    const sc = DEMO_SCENARIOS[id]
                    const active = !liveHardwareMode && scenarioId === id
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => applyScenario(id)}
                        aria-pressed={active}
                        className={`min-h-[36px] rounded-full px-4 text-xs font-medium transition-all duration-200 sm:text-[13px] ${
                          active
                            ? 'bg-white text-[#18201B] shadow-sm'
                            : 'text-[#5C665E] hover:bg-white/50 hover:text-[#18201B]'
                        }`}
                      >
                        {language === 'en' ? sc.nameEn : sc.nameKn}
                      </button>
                    )
                  })}
              </>
            )}
          </div>

          {liveHardwareMode && (
            <div className="flex flex-wrap items-center gap-2">
              <span
                role="status"
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
                  liveReading?.source === 'hardware'
                    ? 'border-[#2E8B63]/25 bg-[#2E8B63]/10 text-[#1E6B4B]'
                    : liveReading?.source === 'simulator'
                      ? 'border-[#E5A922]/35 bg-[#E5A922]/12 text-[#8C6104]'
                      : 'border-stone-200/80 bg-white text-[#5C665E]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    liveReading?.source === 'hardware'
                      ? 'bg-[#2E8B63]'
                      : liveReading?.source === 'simulator'
                        ? 'bg-[#E5A922]'
                        : 'bg-stone-400'
                  }`}
                  aria-hidden="true"
                />
                {liveReading?.source === 'hardware'
                  ? language === 'en'
                    ? `ESP32 Live Connected (${liveReading.endpointLabel || ESP32_HOST_LABEL})`
                    : `ESP32 ನೇರ ಸಂಪರ್ಕ (${liveReading.endpointLabel || ESP32_HOST_LABEL})`
                  : liveReading?.source === 'simulator'
                    ? language === 'en'
                      ? `${liveReading.endpointLabel || ESP32_HOST_LABEL} offline · Simulated data`
                      : `${liveReading.endpointLabel || ESP32_HOST_LABEL} ಆಫ್‌ಲೈನ್ · ಸಿಮ್ಯುಲೇಟರ್ ದತ್ತಾಂಶ`
                    : language === 'en'
                      ? `Connecting to ${ESP32_HOST_LABEL}…`
                      : `${ESP32_HOST_LABEL} ಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ…`}
              </span>

              {onChangeEsp32Url && (
                <label className="inline-flex items-center gap-1.5 rounded-full border border-stone-200/80 bg-white px-3 py-1 text-xs text-[#5C665E]">
                  <span className="text-[11px] font-medium">
                    {language === 'en' ? 'URL:' : 'URL:'}
                  </span>
                  <input
                    type="text"
                    value={esp32Url}
                    onChange={(e) => onChangeEsp32Url(e.target.value)}
                    placeholder={DIRECT_ESP32_URL}
                    aria-label="ESP32 endpoint URL override"
                    className="w-40 bg-transparent font-mono text-xs text-[#18201B] focus:outline-none sm:w-52"
                  />
                </label>
              )}
            </div>
          )}
        </div>

        {/* Interactive Cross-Section SVG Scene */}
        <div className="mt-6">
          <DigesterSceneSvg
            language={language}
            evaluation={evaluation}
            probes={activeProbes}
            flameStatus={effectiveFlameStatus}
            gasTankLevelPct={activeGasTankLevelPct}
            liveTempC={liveTempC}
            tempTrend={
              liveHardwareMode && liveReading
                ? liveReading.tempTrend
                : undefined
            }
            mqAdcRaw={liveMqAdc}
            ledColor={ledColor}
          />
        </div>

        {/* 3-Row Current Readings Table */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-sm">
          <div className="border-b border-stone-200/70 bg-stone-50/70 px-5 py-3">
            <h3 className="text-xs font-medium tracking-wider text-stone-400 uppercase">
              {t.currentReadings.title}
            </h3>
          </div>
          <table className="w-full border-collapse text-left">
            <thead className="sr-only">
              <tr>
                <th scope="col">Metric</th>
                <th scope="col">Reading</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200/70">
              {readingRows.map((row) => (
                <tr
                  key={row.id}
                  className="transition-colors hover:bg-stone-50/60"
                >
                  <td className="px-5 py-3.5 text-sm font-medium text-[#18201B]">
                    {row.label}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono text-sm font-bold text-[#18201B] tabular-nums">
                    {row.value}
                  </td>
                  <td className="w-px py-3.5 pr-5 pl-2 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${row.badge.className}`}
                    >
                      {row.badge.label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/70 bg-stone-50/50 px-5 py-2.5 text-xs text-[#5C665E]">
            <label className="flex flex-1 items-center gap-3">
              <span className="shrink-0 text-[11px] font-medium">
                {language === 'en'
                  ? 'Hypothetical tank level:'
                  : 'ಅಂದಾಜು ಟ್ಯಾಂಕ್ ಮಟ್ಟ:'}
              </span>
              <input
                type="range"
                min={5}
                max={95}
                value={clampedGasPct}
                onChange={(e) =>
                  setHypotheticalTankOverride(Number(e.target.value))
                }
                aria-label="Hypothetical gas tank level"
                className="h-1.5 w-28 cursor-pointer accent-[#227858] sm:w-40"
              />
            </label>
            {hypotheticalTankOverride !== null && (
              <button
                type="button"
                onClick={() => setHypotheticalTankOverride(null)}
                className="text-[11px] font-medium text-[#227858] hover:underline"
              >
                {language === 'en' ? 'Auto' : 'ಸ್ವಯಂ'}
              </button>
            )}
          </div>
        </div>

        {/* 3-Card Diagnostic Row: Farmer box | Why? (technician view) | Event timeline */}
        <div className="mt-6 grid items-stretch gap-5 md:grid-cols-3">
          {/* Card 1: Farmer box */}
          <div className="flex h-full flex-col rounded-2xl border border-stone-200/80 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-medium tracking-wider text-stone-400 uppercase">
                {t.farmerBoxTitle}
              </h3>
              <button
                type="button"
                onClick={handleListenKannada}
                title={t.listenKannada}
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-medium text-[#5C665E] transition-colors hover:border-stone-300 hover:text-[#18201B]"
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

            {/* 3 Tactile Hardware LED lights */}
            <div className="mt-5 flex items-center gap-3.5" aria-hidden="true">
              <span
                className={`h-8 w-8 rounded-full transition-all duration-200 ${
                  isGreen
                    ? 'bg-[#2E8B63] opacity-100 ring-4 ring-[#2E8B63]/25 shadow-[0_0_16px_rgba(46,139,99,0.55)]'
                    : 'border border-black/15 bg-[#2E8B63] opacity-25 shadow-inner'
                }`}
              />
              <span
                className={`h-8 w-8 rounded-full transition-all duration-200 ${
                  isYellow
                    ? 'bg-[#E5A922] opacity-100 ring-4 ring-[#E5A922]/30 shadow-[0_0_16px_rgba(229,169,34,0.55)]'
                    : 'border border-black/15 bg-[#E5A922] opacity-25 shadow-inner'
                }`}
              />
              <span
                className={`h-8 w-8 rounded-full transition-all duration-200 ${
                  isRed
                    ? 'bg-[#D95B43] opacity-100 ring-4 ring-[#D95B43]/30 shadow-[0_0_16px_rgba(217,91,67,0.55)]'
                    : 'border border-black/15 bg-[#D95B43] opacity-25 shadow-inner'
                }`}
              />
            </div>

            <p className="mt-6 text-xs font-medium tracking-wider text-stone-400 uppercase">
              {t.actionLabel}
            </p>
            <p className="mt-1.5 text-base font-bold leading-snug text-[#18201B] sm:text-[17px]">
              {language === 'en' ? evaluation.actionEn : evaluation.actionKn}
            </p>

            {audioState === 'unavailable' && (
              <p className="mt-auto pt-3 text-[11px] text-[#5C665E]">
                {t.audioUnavailable}
              </p>
            )}
          </div>

          {/* Card 2: Why? (technician view) */}
          <div className="flex h-full flex-col rounded-2xl border border-stone-200/80 bg-white p-6 shadow-sm">
            <h3 className="text-xs font-medium tracking-wider text-stone-400 uppercase">
              {t.whyTitle}
            </h3>
            <p className="mt-4 text-xs text-stone-400">
              {t.internalStateLabel}
            </p>
            <p className="mt-0.5 text-lg font-bold tracking-tight text-[#18201B]">
              {evaluation.technicianState === 'Recovery'
                ? language === 'en'
                  ? 'Technician Required — Unrecoverable Stall'
                  : 'ತಂತ್ರಜ್ಞರ ಭೇಟಿ ಅಗತ್ಯ — ಸ್ಥಗಿತಗೊಂಡ ಸ್ಥಿತಿ'
                : evaluation.technicianState}
            </p>

            {evaluation.firedSignals.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-[#5C665E]">
                {t.noWarningSignals}
              </p>
            ) : (
              <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#18201B]">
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
          <div className="flex h-full flex-col rounded-2xl border border-stone-200/80 bg-white p-6 shadow-sm">
            <h3 className="text-xs font-medium tracking-wider text-stone-400 uppercase">
              {t.timelineTitle}
            </h3>
            <ul className="mt-4 max-h-52 flex-1 space-y-2.5 overflow-y-auto pr-1 text-xs leading-relaxed text-[#18201B]">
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
                  {activeProbes.map((probe) => (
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
                      {activePressure.currentKpa.toFixed(2)} kPa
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
                      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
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
                            name={td.chartSlurryLabel}
                            stroke="#227858"
                            strokeWidth={2}
                          />
                          <Line
                            type="monotone"
                            dataKey="outsideC"
                            name={td.chartOutsideLabel}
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
                    {(
                      [
                        {
                          key: 'tempDropThresholdC',
                          label: td.tempDropLabel,
                          step: '0.1',
                          min: 0.1,
                          max: 20,
                        },
                        {
                          key: 'lowTempThresholdC',
                          label: td.lowTempLabel,
                          step: '0.5',
                          min: 0,
                          max: 50,
                        },
                        {
                          key: 'pressureDropThresholdKpa',
                          label: td.pressureDropLabel,
                          step: '0.05',
                          min: 0.05,
                          max: 10,
                        },
                        {
                          key: 'phMin',
                          label: td.phMinLabel,
                          step: '0.1',
                          min: 0,
                          max: 14,
                        },
                        {
                          key: 'phMax',
                          label: td.phMaxLabel,
                          step: '0.1',
                          min: 0,
                          max: 14,
                        },
                      ] as {
                        key: EditableThresholdKey
                        label: string
                        step: string
                        min: number
                        max: number
                      }[]
                    ).map(({ key, label, step, min, max }) => (
                      <label key={key} className="text-[11px] text-[#5C665E]">
                        {label}
                        <input
                          type="number"
                          step={step}
                          min={min}
                          max={max}
                          value={thresholdDrafts[key]}
                          onChange={(e) => {
                            const raw = e.target.value
                            setThresholdDrafts((prev) => ({
                              ...prev,
                              [key]: raw,
                            }))
                            if (raw.trim() === '') return
                            const num = Number(raw)
                            if (
                              Number.isFinite(num) &&
                              num >= min &&
                              num <= max
                            ) {
                              setThresholds((prev) => ({
                                ...prev,
                                [key]: num,
                              }))
                            }
                          }}
                          onBlur={() => {
                            const num = Number(thresholdDrafts[key])
                            const valid =
                              thresholdDrafts[key].trim() !== '' &&
                              Number.isFinite(num) &&
                              num >= min &&
                              num <= max
                            if (!valid) {
                              setThresholdDrafts((prev) => ({
                                ...prev,
                                [key]: String(thresholds[key]),
                              }))
                            }
                          }}
                          className="mt-1 block min-h-[34px] w-full rounded border border-[#DDE2DA] bg-[#F4F6F1] px-2 font-mono text-xs text-[#18201B]"
                        />
                      </label>
                    ))}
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
