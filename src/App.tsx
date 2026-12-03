import { useEffect, useRef, useState } from 'react'
import type {
  Language,
  RuleEngineEvaluation,
  TechnicianState,
} from './types/bioguard'
import { Navbar, type DashboardView } from './components/Navbar'
import { DashboardSection } from './components/DashboardSection'
import {
  TechnicianPage,
  type TelemetryHistoryPoint,
} from './components/TechnicianPage'
import {
  ESP32_POLL_INTERVAL_MS,
  ESP32_URL_STORAGE_KEY,
  TECHNICIAN_POLL_INTERVAL_MS,
  applyDeadbandSmoothing,
  getSavedOrDefaultEsp32Url,
  readTelemetryReading,
  type TelemetryReading,
} from './data/hardwareAdapter'
import {
  detectWeirdSituations,
  evaluateLiveHardwareReading,
  type AnomalyFaultCode,
  type AnomalyIncident,
  type DetectedAnomaly,
} from './engine/ruleEngine'

const DEFAULT_STOVE_SESSION = {
  active: false,
  startedAt: null,
  expiresAt: null,
}

export function App() {
  const [language, setLanguage] = useState<Language>('en')
  const [activeView, setActiveView] = useState<DashboardView>('farmer')
  const [liveHardwareMode, setLiveHardwareMode] = useState(true)
  const [esp32Url, setEsp32Url] = useState<string>(() =>
    getSavedOrDefaultEsp32Url(),
  )
  const [liveReading, setLiveReading] = useState<TelemetryReading | null>(null)
  const [technicianEvaluation, setTechnicianEvaluation] =
    useState<RuleEngineEvaluation | null>(null)
  const [telemetryHistory, setTelemetryHistory] = useState<
    TelemetryHistoryPoint[]
  >([])
  const [activeAnomalies, setActiveAnomalies] = useState<DetectedAnomaly[]>([])
  const [incidentLog, setIncidentLog] = useState<AnomalyIncident[]>([])

  const liveStepRef = useRef(0)
  const previousSmoothedRef = useRef<TelemetryReading | null>(null)
  const previousTechStateRef = useRef<TechnicianState | null>(null)
  const lastLoggedFaultsRef = useRef<Set<AnomalyFaultCode>>(new Set())

  useEffect(() => {
    document.documentElement.lang = language === 'kn' ? 'kn' : 'en'
  }, [language])

  const shouldPollEsp32 = liveHardwareMode || activeView === 'technician'

  useEffect(() => {
    if (!shouldPollEsp32) return
    let cancelled = false

    const poll = async () => {
      const prevAny = previousSmoothedRef.current
      const prevSameSource =
        prevAny && prevAny.source === 'hardware' ? prevAny : null
      const raw = await readTelemetryReading(
        liveStepRef.current,
        esp32Url,
        prevSameSource,
      )
      if (cancelled) return
      liveStepRef.current += 1

      const transitionedToLive =
        raw.source === 'hardware' && prevAny?.source !== 'hardware'
      const prevForComparison =
        prevAny && prevAny.source === raw.source ? prevAny : null
      const smoothed = applyDeadbandSmoothing(raw, prevForComparison)
      previousSmoothedRef.current = smoothed
      setLiveReading(smoothed)

      if (transitionedToLive) {
        previousTechStateRef.current = null
        lastLoggedFaultsRef.current = new Set()
        setIncidentLog((prev) => prev.filter((inc) => inc.id.startsWith('inc-hw-')))
      }

      const nextEval = evaluateLiveHardwareReading({
        reading: smoothed,
        previousState: previousTechStateRef.current,
        stoveSession: DEFAULT_STOVE_SESSION,
      })
      previousTechStateRef.current = nextEval.technicianState
      setTechnicianEvaluation(nextEval)

      setTelemetryHistory((prev) => {
        const nextPoint: TelemetryHistoryPoint = {
          timeLabel: smoothed.timestamp,
          slurryC: Number(smoothed.slurryTempC.toFixed(1)),
          gasTankPct: smoothed.gasTankLevelPct,
        }
        const base = transitionedToLive ? [] : prev
        return [...base.slice(-23), nextPoint]
      })

      const detected = detectWeirdSituations({
        current: smoothed,
        previous: prevForComparison,
      })
      setActiveAnomalies(detected)

      const nextFaultCodes = new Set(detected.map((a) => a.code))
      const newlyTriggered = detected.filter(
        (a) => !lastLoggedFaultsRef.current.has(a.code),
      )
      lastLoggedFaultsRef.current = nextFaultCodes

      if (newlyTriggered.length > 0) {
        const prefix = smoothed.source === 'hardware' ? 'inc-hw' : 'inc-sim'
        const snapshot = `Temp ${smoothed.rawSlurryTempC.toFixed(1)}°C | Tank ${smoothed.gasTankLevelPct}% | MQ ${smoothed.rawMqAdc} | ${smoothed.gasPressure}`
        setIncidentLog((prev) => [
          ...newlyTriggered.map((item) => ({
            id: `${prefix}-${smoothed.receivedAtMs}-${item.code}`,
            timestamp: smoothed.timestamp,
            code: item.code,
            severity: item.severity,
            sensorSnapshot: snapshot,
            actionEn: item.actionEn,
            actionKn: item.actionKn,
          })),
          ...prev,
        ])
      }
    }

    const intervalMs =
      activeView === 'technician'
        ? TECHNICIAN_POLL_INTERVAL_MS
        : ESP32_POLL_INTERVAL_MS

    void poll()
    const timer = window.setInterval(() => {
      void poll()
    }, intervalMs)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [shouldPollEsp32, esp32Url, activeView])

  const handleToggleLiveHardware = () => {
    setLiveHardwareMode((prev) => !prev)
  }

  const handleExitLiveHardware = () => {
    setLiveHardwareMode(false)
  }

  const handleChangeEsp32Url = (nextUrl: string) => {
    setEsp32Url(nextUrl)
    if (typeof window !== 'undefined' && window.localStorage) {
      if (nextUrl.trim() && nextUrl.includes('/data')) {
        window.localStorage.setItem(ESP32_URL_STORAGE_KEY, nextUrl.trim())
      } else {
        window.localStorage.removeItem(ESP32_URL_STORAGE_KEY)
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F1] text-[#18201B]">
      <Navbar
        language={language}
        onToggleLanguage={setLanguage}
        activeView={activeView}
        onChangeView={setActiveView}
      />
      <main>
        <div className={activeView === 'farmer' ? 'block' : 'hidden'}>
          <DashboardSection
            language={language}
            liveHardwareMode={liveHardwareMode}
            liveReading={liveReading}
            esp32Url={esp32Url}
            onChangeEsp32Url={handleChangeEsp32Url}
            onToggleLiveHardware={handleToggleLiveHardware}
            onExitLiveHardware={handleExitLiveHardware}
          />
        </div>
        {activeView === 'technician' && (
          <TechnicianPage
            language={language}
            reading={liveReading}
            evaluation={technicianEvaluation}
            activeAnomalies={activeAnomalies}
            telemetryHistory={telemetryHistory}
            incidentLog={incidentLog}
            liveHardwareMode={liveHardwareMode}
            onToggleLiveHardware={handleToggleLiveHardware}
            esp32Url={esp32Url}
            onChangeEsp32Url={handleChangeEsp32Url}
          />
        )}
      </main>
    </div>
  )
}

export default App
