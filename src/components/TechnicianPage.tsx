import { useEffect, useRef, useState } from 'react'
import { Download, Send } from 'lucide-react'
import type { Language, RuleEngineEvaluation } from '../types/bioguard'
import {
  DIRECT_ESP32_URL,
  clearStaleSavedEsp32Urls,
  type TelemetryReading,
} from '../data/hardwareAdapter'
import type {
  AnomalyIncident,
  DetectedAnomaly,
} from '../engine/ruleEngine'
import { sendTelegramAnalysis } from '../utils/telegramAlert'

export interface TelemetryHistoryPoint {
  timeLabel: string
  slurryC: number
  gasTankPct: number
}

interface LiveChartSample {
  id: number
  timestamp: string
  tempC: number
  gasPct: number
  mqRawAdc: number
  source: 'hardware' | 'simulator'
}

const MAX_HISTORY_SAMPLES = 30

function formatTimeWithSeconds(ms: number): string {
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

interface TechnicianPageProps {
  language: Language
  reading: TelemetryReading | null
  evaluation: RuleEngineEvaluation | null
  activeAnomalies: DetectedAnomaly[]
  telemetryHistory: TelemetryHistoryPoint[]
  incidentLog: AnomalyIncident[]
  liveHardwareMode: boolean
  onToggleLiveHardware: () => void
  esp32Url?: string
  onChangeEsp32Url?: (url: string) => void
}

function csvEscape(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

export function TechnicianPage({
  language,
  reading,
  evaluation,
  activeAnomalies,
  telemetryHistory: _externalTelemetryHistory,
  incidentLog,
  liveHardwareMode,
  onToggleLiveHardware,
  esp32Url = DIRECT_ESP32_URL,
  onChangeEsp32Url,
}: TechnicianPageProps) {
  const isEn = language === 'en'
  const hasAnomaly = activeAnomalies.length > 0
  const [liveHistory, setLiveHistory] = useState<LiveChartSample[]>([])
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)
  const [testAlertState, setTestAlertState] = useState<
    'idle' | 'sending' | 'sent' | 'error'
  >('idle')
  const lastRecordedMsRef = useRef<number | null>(null)
  const prevUrlRef = useRef<string>(esp32Url)
  const testAlertTimerRef = useRef<number | null>(null)

  useEffect(() => {
    clearStaleSavedEsp32Urls()
    const normalized = esp32Url.trim().replace(/\/+$/, '')
    if (
      onChangeEsp32Url &&
      (normalized === 'http://10.85.209.175' ||
        normalized === 'https://10.85.209.175' ||
        normalized === '/esp32')
    ) {
      onChangeEsp32Url(DIRECT_ESP32_URL)
    }
    // Run once on mount to migrate any saved root URL to http://10.85.209.175/data
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Clear history when the target URL changes
  useEffect(() => {
    if (prevUrlRef.current !== esp32Url) {
      prevUrlRef.current = esp32Url
      lastRecordedMsRef.current = null
      setLiveHistory([])
      setHoveredIdx(null)
    }
  }, [esp32Url])

  // Rolling 30-sample live buffer: append on every poll, clear stale simulator samples on first live hardware packet
  useEffect(() => {
    if (!reading) return
    if (lastRecordedMsRef.current === reading.receivedAtMs) return
    lastRecordedMsRef.current = reading.receivedAtMs

    const exactTemp = Number(reading.rawSlurryTempC.toFixed(1))
    const exactGasPct =
      reading.rawMqAdc > 0
        ? Number(((reading.rawMqAdc / 4095) * 100).toFixed(1))
        : reading.rawGasTankLevelPct

    const nextSample: LiveChartSample = {
      id: reading.receivedAtMs,
      timestamp: formatTimeWithSeconds(reading.receivedAtMs),
      tempC: exactTemp,
      gasPct: exactGasPct,
      mqRawAdc: reading.rawMqAdc,
      source: reading.source,
    }

    setLiveHistory((prev) => {
      const base =
        reading.source === 'hardware'
          ? prev.filter((item) => item.source === 'hardware')
          : prev
      return [...base.slice(-(MAX_HISTORY_SAMPLES - 1)), nextSample]
    })
  }, [reading])
  const hasCritical = activeAnomalies.some((a) => a.severity === 'critical')

  const isHardwareConnected = reading?.source === 'hardware'
  const deadbandActive =
    reading !== null &&
    (reading.slurryTempC !== reading.rawSlurryTempC ||
      reading.gasTankLevelPct !== reading.rawGasTankLevelPct ||
      reading.mqAdcRaw !== reading.rawMqAdc)

  const handleDownloadCsv = () => {
    const header =
      'Timestamp,FaultCode,Severity,SensorSnapshot,RecommendedTechnicianAction'
    const rows = incidentLog.map((item) =>
      [
        csvEscape(item.timestamp),
        csvEscape(item.code),
        csvEscape(item.severity.toUpperCase()),
        csvEscape(item.sensorSnapshot),
        csvEscape(isEn ? item.actionEn : item.actionKn),
      ].join(','),
    )
    const blob = new Blob([[header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `bioguard-technician-incidents-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const handleSendTestAlert = async () => {
    if (testAlertState === 'sending') return
    if (testAlertTimerRef.current !== null) {
      window.clearTimeout(testAlertTimerRef.current)
      testAlertTimerRef.current = null
    }
    setTestAlertState('sending')

    const result = await sendTelegramAnalysis({
      farmerStatus: evaluation?.farmerStatus ?? 'GREEN',
      slurryTempC: reading ? reading.rawSlurryTempC : 0,
      mqRawAdc: reading ? reading.rawMqAdc : 0,
      gasTankLevelPct: reading ? reading.gasTankLevelPct : 0,
      diagnosis:
        evaluation?.whyEn ?? 'Manual technician Telegram connectivity test.',
      recommendedAction:
        evaluation?.actionEn ?? 'Continue normal monitoring.',
      anomalies: activeAnomalies.map((a) => a.code),
      source: reading?.source ?? 'simulator',
      timestamp: reading?.timestamp,
      isTest: true,
    })

    setTestAlertState(result.ok ? 'sent' : 'error')
    testAlertTimerRef.current = window.setTimeout(() => {
      setTestAlertState('idle')
      testAlertTimerRef.current = null
    }, 3500)
  }

  const max7219DotClass =
    evaluation?.farmerStatus === 'RED'
      ? 'bg-[#D95B43] ring-4 ring-[#D95B43]/25'
      : evaluation?.farmerStatus === 'YELLOW'
        ? 'bg-[#E5A922] ring-4 ring-[#E5A922]/25'
        : 'bg-[#2E8B63] ring-4 ring-[#2E8B63]/20'

  const max7219Label = evaluation
    ? `${evaluation.farmerStatus} · ${isEn ? evaluation.statusHeadlineEn : evaluation.statusHeadlineKn}`
    : isEn
      ? 'Waiting for packet'
      : 'ಪ್ಯಾಕೆಟ್ ನಿರೀಕ್ಷಿಸಲಾಗುತ್ತಿದೆ'

  return (
    <section className="bg-[#F4F6F1] pt-6 pb-16">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        {/* Page Heading */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium tracking-wider text-stone-400 uppercase">
              {isEn ? 'ESP32 Diagnostics' : 'ESP32 ರೋಗನಿರ್ಣಯ'}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-[-0.02em] text-[#18201B] sm:text-[28px]">
              {isEn ? 'Technician Telemetry & Anomaly Log' : 'ತಂತ್ರಜ್ಞರ ಟೆಲಿಮೆಟ್ರಿ ಮತ್ತು ದೋಷ ದಾಖಲೆ'}
            </h1>
          </div>

          <button
            type="button"
            onClick={onToggleLiveHardware}
            aria-pressed={liveHardwareMode}
            className={`inline-flex min-h-[36px] items-center gap-2 rounded-full border px-4 text-xs font-medium transition-all duration-200 ${
              liveHardwareMode
                ? 'border-[#227858]/30 bg-white text-[#18201B] shadow-sm'
                : 'border-stone-200/80 bg-white/80 text-[#5C665E] hover:text-[#18201B]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                liveHardwareMode ? 'bg-[#2E8B63]' : 'bg-stone-400'
              }`}
              aria-hidden="true"
            />
            {isEn
              ? liveHardwareMode
                ? 'Farmer View Synced: Live'
                : 'Sync Farmer View to Live'
              : liveHardwareMode
                ? 'ರೈತ ನೋಟ: ಲೈವ್ ಸಿಂಕ್'
                : 'ರೈತ ನೋಟವನ್ನು ಲೈವ್ ಮಾಡಿ'}
          </button>
        </div>

        {/* Top Status Strip */}
        <div className="mt-5 rounded-2xl border border-stone-200/80 bg-white px-5 py-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                      reading === null
                        ? 'bg-stone-400'
                        : isHardwareConnected
                          ? 'bg-[#2E8B63]'
                          : 'bg-[#E5A922]'
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                      reading === null
                        ? 'bg-stone-400'
                        : isHardwareConnected
                          ? 'bg-[#2E8B63]'
                          : 'bg-[#E5A922]'
                    }`}
                  />
                </span>
                <span className="font-mono font-semibold text-[#18201B]">
                  {reading?.endpointLabel
                    ? `http://${reading.endpointLabel}`
                    : DIRECT_ESP32_URL}
                </span>
                <span
                  className={
                    isHardwareConnected
                      ? 'rounded-full bg-[#2E8B63]/12 px-2.5 py-0.5 font-semibold text-[#1E6B4B]'
                      : 'text-[#5C665E]'
                  }
                >
                  {reading === null
                    ? isEn
                      ? 'Connecting…'
                      : 'ಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ…'
                    : isHardwareConnected
                      ? isEn
                        ? 'Live Connected'
                        : 'ನೇರ ಸಂಪರ್ಕದಲ್ಲಿದೆ'
                      : isEn
                        ? 'Fallback Simulator'
                        : 'ಸಿಮ್ಯುಲೇಟರ್ ಮೋಡ್'}
                </span>
              </div>

              {onChangeEsp32Url && (
                <label className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-[11px] text-[#5C665E]">
                  <span className="font-semibold text-stone-400 uppercase">
                    URL
                  </span>
                  <input
                    type="text"
                    value={esp32Url}
                    onChange={(e) => onChangeEsp32Url(e.target.value)}
                    placeholder={DIRECT_ESP32_URL}
                    aria-label="ESP32 telemetry URL"
                    className="w-44 bg-transparent font-mono text-xs text-[#18201B] focus:outline-none sm:w-56"
                  />
                </label>
              )}

              <span className="hidden h-4 w-px bg-stone-200 sm:inline-block" />

              <div className="flex items-center gap-1.5 text-[#5C665E]">
                <span className="text-[11px] tracking-wider text-stone-400 uppercase">
                  {isEn ? 'Last Packet' : 'ಕೊನೆಯ ಪ್ಯಾಕೆಟ್'}:
                </span>
                <span className="font-mono font-semibold text-[#18201B]">
                  {reading?.timestamp ?? '--:--'}
                </span>
              </div>

              {deadbandActive && (
                <>
                  <span className="hidden h-4 w-px bg-stone-200 sm:inline-block" />
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-[#5C665E]">
                    {isEn ? 'Deadband filter active' : 'ಡೆಡ್‌ಬ್ಯಾಂಡ್ ಫಿಲ್ಟರ್ ಸಕ್ರಿಯ'}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSendTestAlert}
                disabled={testAlertState === 'sending'}
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-[#18201B] transition-colors hover:border-stone-300 disabled:opacity-60"
              >
                <Send className="h-3 w-3 text-[#227858]" aria-hidden="true" />
                <span>
                  {testAlertState === 'sending'
                    ? isEn
                      ? 'Sending…'
                      : 'ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ…'
                    : isEn
                      ? 'Send Test Alert'
                      : 'ಪರೀಕ್ಷಾ ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಿ'}
                </span>
              </button>

              {testAlertState === 'sent' && (
                <span className="rounded-full bg-[#2E8B63]/12 px-2.5 py-1 text-xs font-semibold text-[#1E6B4B]">
                  {isEn ? 'Sent!' : 'ಕಳುಹಿಸಲಾಗಿದೆ!'}
                </span>
              )}

              {testAlertState === 'error' && (
                <span className="rounded-full bg-[#D95B43]/12 px-2.5 py-1 text-xs font-semibold text-[#B8412B]">
                  {isEn ? 'Failed' : 'ವಿಫಲವಾಗಿದೆ'}
                </span>
              )}

              <span
                role="status"
                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  hasAnomaly
                    ? hasCritical
                      ? 'bg-[#D95B43]/15 text-[#B8412B]'
                      : 'bg-[#E5A922]/15 text-[#8C6104]'
                    : 'bg-[#2E8B63]/12 text-[#1E6B4B]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    hasAnomaly
                      ? hasCritical
                        ? 'bg-[#D95B43]'
                        : 'bg-[#E5A922]'
                      : 'bg-[#2E8B63]'
                  }`}
                  aria-hidden="true"
                />
                {hasAnomaly
                  ? isEn
                    ? `Anomaly Detected (${activeAnomalies.length})`
                    : `ದೋಷ ಪತ್ತೆಯಾಗಿದೆ (${activeAnomalies.length})`
                  : isEn
                    ? 'System Stable'
                    : 'ವ್ಯವಸ್ಥೆ ಸ್ಥಿರವಾಗಿದೆ'}
              </span>
            </div>
          </div>

          {!isHardwareConnected && reading?.connectionError && (
            <div className="mt-3 rounded-xl border border-[#E5A922]/35 bg-[#E5A922]/10 px-3.5 py-2 text-xs text-[#8C6104]">
              <span className="font-semibold">
                {isEn ? 'Connection diagnostic: ' : 'ಸಂಪರ್ಕ ದೋಷ: '}
              </span>
              <span className="font-mono break-all">
                {reading.connectionError}
              </span>
            </div>
          )}
        </div>

        {/* Active Anomaly Alert Banner (only shown when genuine anomaly is active) */}
        {hasAnomaly && (
          <div className="mt-4 space-y-2">
            {activeAnomalies.map((anomaly) => (
              <div
                key={anomaly.code}
                className={`rounded-2xl border px-5 py-3.5 shadow-sm ${
                  anomaly.severity === 'critical'
                    ? 'border-[#D95B43]/35 bg-[#D95B43]/8'
                    : 'border-[#E5A922]/40 bg-[#E5A922]/10'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                        anomaly.severity === 'critical'
                          ? 'bg-[#D95B43] text-white'
                          : 'bg-[#E5A922] text-[#18201B]'
                      }`}
                    >
                      {anomaly.code}
                    </span>
                    <span className="text-sm font-bold text-[#18201B]">
                      {isEn ? anomaly.titleEn : anomaly.titleKn}
                    </span>
                  </div>
                  <span className="text-xs text-[#5C665E]">
                    {isEn ? anomaly.detailEn : anomaly.detailKn}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-medium text-[#18201B]">
                  {isEn ? 'Action: ' : 'ಕ್ರಮ: '}
                  {isEn ? anomaly.actionEn : anomaly.actionKn}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Full Raw ESP32 Telemetry Grid */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* 1. Slurry Temp (°C) */}
          <div className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium tracking-wider text-stone-400 uppercase">
              {isEn ? 'Slurry Temp' : 'ಸ್ಲರಿ ಉಷ್ಣಾಂಶ'}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#18201B] tabular-nums">
              {reading ? `${reading.slurryTempC.toFixed(1)} °C` : '-- °C'}
            </p>
            <p className="mt-1 text-xs text-[#5C665E]">
              {reading
                ? isEn
                  ? `Raw probe: ${reading.rawSlurryTempC.toFixed(1)} °C (±0.2°C deadband)`
                  : `ಮೂಲ ಪ್ರೋಬ್: ${reading.rawSlurryTempC.toFixed(1)} °C`
                : '—'}
            </p>
          </div>

          {/* 2. Temp Rate (Δ°C/hr) */}
          <div className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium tracking-wider text-stone-400 uppercase">
              {isEn ? 'Temp Rate (Δ°C/hr)' : 'ಉಷ್ಣಾಂಶ ದರ (Δ°C/ಗಂ)'}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#18201B] tabular-nums">
              {reading
                ? `${reading.tempRateCPerHour >= 0 ? '+' : ''}${reading.tempRateCPerHour.toFixed(1)} °C/hr`
                : '-- °C/hr'}
            </p>
            <p className="mt-1 text-xs text-[#5C665E]">
              {reading
                ? isEn
                  ? `${reading.sampleMinutes} min window · Trend: ${reading.tempTrend}`
                  : `${reading.sampleMinutes} ನಿಮಿಷ ಅವಧಿ`
                : '—'}
            </p>
          </div>

          {/* 3. MQ Gas Raw (ADC 0–4095) */}
          <div className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium tracking-wider text-stone-400 uppercase">
              {isEn ? 'MQ Gas Raw (ADC)' : 'MQ ಗ್ಯಾಸ್ ರಾ (ADC)'}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#18201B] tabular-nums">
              {reading ? `${reading.mqAdcRaw}` : '--'}
              <span className="ml-1 text-sm font-normal text-[#5C665E]">
                / 4095
              </span>
            </p>
            <p className="mt-1 text-xs text-[#5C665E]">
              {reading
                ? isEn
                  ? `Raw ADC: ${reading.rawMqAdc} (±2% deadband)`
                  : `ಮೂಲ ADC: ${reading.rawMqAdc}`
                : '—'}
            </p>
          </div>

          {/* 4. Gas Pressure State */}
          <div className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium tracking-wider text-stone-400 uppercase">
              {isEn ? 'Gas Pressure State' : 'ಗ್ಯಾಸ್ ಒತ್ತಡ ಸ್ಥಿತಿ'}
            </p>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="font-mono text-2xl font-bold text-[#18201B]">
                {reading ? reading.gasPressure : '--'}
              </span>
              {reading && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    reading.gasPressure === 'LOW'
                      ? 'bg-[#D95B43]/12 text-[#B8412B]'
                      : 'bg-[#2E8B63]/12 text-[#1E6B4B]'
                  }`}
                >
                  {reading.pressureKpa.toFixed(2)} kPa
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#5C665E]">
              {reading
                ? isEn
                  ? `Tared baseline: ${reading.taredBaselineKpa.toFixed(2)} kPa`
                  : `ಮೂಲ ಮಟ್ಟ: ${reading.taredBaselineKpa.toFixed(2)} kPa`
                : '—'}
            </p>
          </div>

          {/* 5. Gas Tank Level (%) */}
          <div className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium tracking-wider text-stone-400 uppercase">
              {isEn ? 'Gas Tank Level' : 'ಗ್ಯಾಸ್ ಟ್ಯಾಂಕ್ ಮಟ್ಟ'}
            </p>
            <p className="mt-2 font-mono text-2xl font-bold text-[#18201B] tabular-nums">
              {reading ? `${reading.gasTankLevelPct}%` : '--%'}
            </p>
            <p className="mt-1 text-xs text-[#5C665E]">
              {reading
                ? isEn
                  ? `~${Math.round(reading.gasTankLevelPct * 0.9)} min cooking reserve`
                  : `~${Math.round(reading.gasTankLevelPct * 0.9)} ನಿಮಿಷ ಅಡುಗೆ ಸಾಮರ್ಥ್ಯ`
                : '—'}
            </p>
          </div>

          {/* 6. MAX7219 / LCD Output State */}
          <div className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium tracking-wider text-stone-400 uppercase">
              {isEn ? 'MAX7219 / LCD Output' : 'MAX7219 / LCD ಸ್ಥಿತಿ'}
            </p>
            <div className="mt-2.5 flex items-center gap-3">
              <span
                className={`h-4 w-4 shrink-0 rounded-full ${max7219DotClass}`}
                aria-hidden="true"
              />
              <span className="text-base font-bold text-[#18201B]">
                {max7219Label}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[#5C665E]">
              {evaluation
                ? isEn
                  ? `Engine state: ${evaluation.technicianState}`
                  : `ಎಂಜಿನ್ ಸ್ಥಿತಿ: ${evaluation.technicianState}`
                : '—'}
            </p>
          </div>
        </div>

        {/* Live Trend Chart (Dynamic SVG Polyline) */}
        {(() => {
          const chartWidth = 720
          const chartHeight = 230
          const padLeft = 44
          const padRight = 44
          const padTop = 18
          const padBottom = 30
          const plotW = chartWidth - padLeft - padRight
          const plotH = chartHeight - padTop - padBottom

          const mapX = (index: number, total: number) => {
            if (total <= 1) return padLeft + plotW / 2
            return Number((padLeft + (index / (total - 1)) * plotW).toFixed(1))
          }
          const mapTempY = (tempC: number) => {
            const clamped = Math.max(0, Math.min(45, tempC))
            return Number((padTop + (1 - clamped / 45) * plotH).toFixed(1))
          }
          const mapGasY = (gasPct: number) => {
            const clamped = Math.max(0, Math.min(100, gasPct))
            return Number((padTop + (1 - clamped / 100) * plotH).toFixed(1))
          }

          const tempPoints = liveHistory
            .map((pt, i) => `${mapX(i, liveHistory.length)},${mapTempY(pt.tempC)}`)
            .join(' ')
          const gasPoints = liveHistory
            .map((pt, i) => `${mapX(i, liveHistory.length)},${mapGasY(pt.gasPct)}`)
            .join(' ')

          const activeSample =
            hoveredIdx !== null && liveHistory[hoveredIdx]
              ? liveHistory[hoveredIdx]
              : liveHistory[liveHistory.length - 1] ?? null

          const tempTicks = [0, 15, 30, 45]
          const gasTicks = [0, 25, 50, 75, 100]
          const firstPt = liveHistory[0]
          const midPt =
            liveHistory.length >= 3
              ? liveHistory[Math.floor(liveHistory.length / 2)]
              : null
          const lastPt =
            liveHistory.length >= 2
              ? liveHistory[liveHistory.length - 1]
              : null

          return (
            <div className="mt-6 rounded-2xl border border-stone-200/80 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium tracking-wider text-stone-400 uppercase">
                    {isEn ? 'Live Trend Chart' : 'ಲೈವ್ ಪ್ರವೃತ್ತಿ ಗ್ರಾಫ್'}
                  </p>
                  <h2 className="mt-1 text-sm font-semibold text-[#18201B]">
                    {isEn
                      ? 'Slurry Temperature (°C) & Gas Tank Level (%)'
                      : 'ಸ್ಲರಿ ಉಷ್ಣಾಂಶ (°C) ಮತ್ತು ಗ್ಯಾಸ್ ಟ್ಯಾಂಕ್ ಮಟ್ಟ (%)'}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeSample && (
                    <span className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 font-mono text-[11px] text-[#18201B]">
                      {activeSample.timestamp} · {activeSample.tempC.toFixed(1)}°C ·{' '}
                      {activeSample.gasPct.toFixed(1)}% (ADC {activeSample.mqRawAdc})
                    </span>
                  )}
                  <span className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-[#5C665E]">
                    {liveHistory.length}{' '}
                    {isEn
                      ? liveHistory.length === 1
                        ? 'sample'
                        : 'samples'
                      : 'ಮಾದರಿಗಳು'}
                  </span>
                </div>
              </div>

              <div className="mt-4 w-full">
                <svg
                  viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  className="block h-64 w-full select-none"
                  role="img"
                  aria-label="Live Slurry Temperature and Gas Tank Level trend chart"
                >
                  {/* Horizontal Grid Lines + Left Temp Axis (0-45°C) */}
                  {tempTicks.map((tVal) => {
                    const y = mapTempY(tVal)
                    return (
                      <g key={`temp-tick-${tVal}`}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={chartWidth - padRight}
                          y2={y}
                          stroke="#DDE2DA"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                        <text
                          x={padLeft - 8}
                          y={y + 3.5}
                          textAnchor="end"
                          fontSize="10.5"
                          fill="#227858"
                        >
                          {tVal}°C
                        </text>
                      </g>
                    )
                  })}

                  {/* Right Gas Level Axis (0-100%) */}
                  {gasTicks.map((gVal) => {
                    const y = mapGasY(gVal)
                    return (
                      <text
                        key={`gas-tick-${gVal}`}
                        x={chartWidth - padRight + 8}
                        y={y + 3.5}
                        textAnchor="start"
                        fontSize="10.5"
                        fill="#B7791F"
                      >
                        {gVal}%
                      </text>
                    )
                  })}

                  {/* Axes Borders */}
                  <line
                    x1={padLeft}
                    y1={padTop}
                    x2={padLeft}
                    y2={chartHeight - padBottom}
                    stroke="#DDE2DA"
                    strokeWidth="1"
                  />
                  <line
                    x1={chartWidth - padRight}
                    y1={padTop}
                    x2={chartWidth - padRight}
                    y2={chartHeight - padBottom}
                    stroke="#DDE2DA"
                    strokeWidth="1"
                  />
                  <line
                    x1={padLeft}
                    y1={chartHeight - padBottom}
                    x2={chartWidth - padRight}
                    y2={chartHeight - padBottom}
                    stroke="#DDE2DA"
                    strokeWidth="1"
                  />

                  {/* X-Axis Timestamps */}
                  {firstPt && (
                    <text
                      x={mapX(0, liveHistory.length)}
                      y={chartHeight - 10}
                      textAnchor={liveHistory.length === 1 ? 'middle' : 'start'}
                      fontSize="10.5"
                      fill="#5C665E"
                    >
                      {firstPt.timestamp}
                    </text>
                  )}
                  {midPt && (
                    <text
                      x={mapX(Math.floor(liveHistory.length / 2), liveHistory.length)}
                      y={chartHeight - 10}
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="#5C665E"
                    >
                      {midPt.timestamp}
                    </text>
                  )}
                  {lastPt && (
                    <text
                      x={mapX(liveHistory.length - 1, liveHistory.length)}
                      y={chartHeight - 10}
                      textAnchor="end"
                      fontSize="10.5"
                      fill="#5C665E"
                    >
                      {lastPt.timestamp}
                    </text>
                  )}

                  {/* Polylines (drawn when >= 2 samples) */}
                  {liveHistory.length >= 2 && (
                    <>
                      <polyline
                        fill="none"
                        stroke="#227858"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={tempPoints}
                      />
                      <polyline
                        fill="none"
                        stroke="#E5A922"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={gasPoints}
                      />
                    </>
                  )}

                  {/* Active Point Dots + Hover Targets */}
                  {liveHistory.map((pt, i) => {
                    const cx = mapX(i, liveHistory.length)
                    const cyTemp = mapTempY(pt.tempC)
                    const cyGas = mapGasY(pt.gasPct)
                    const isLatest = i === liveHistory.length - 1
                    const isHovered = i === hoveredIdx

                    return (
                      <g key={pt.id}>
                        {(isLatest || isHovered) && (
                          <line
                            x1={cx}
                            y1={padTop}
                            x2={cx}
                            y2={chartHeight - padBottom}
                            stroke="#5C665E"
                            strokeOpacity="0.25"
                            strokeDasharray="2 2"
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cyTemp}
                          r={isLatest || isHovered ? 4.5 : 3}
                          fill="#227858"
                          stroke="#FFFFFF"
                          strokeWidth="1.5"
                        />
                        <circle
                          cx={cx}
                          cy={cyGas}
                          r={isLatest || isHovered ? 4.5 : 3}
                          fill="#E5A922"
                          stroke="#FFFFFF"
                          strokeWidth="1.5"
                        />
                        <rect
                          x={cx - 10}
                          y={padTop}
                          width={20}
                          height={plotH}
                          fill="transparent"
                          onMouseEnter={() => setHoveredIdx(i)}
                          onMouseLeave={() => setHoveredIdx(null)}
                        />
                      </g>
                    )
                  })}

                  {liveHistory.length === 0 && (
                    <text
                      x={chartWidth / 2}
                      y={chartHeight / 2}
                      textAnchor="middle"
                      fontSize="12"
                      fill="#5C665E"
                    >
                      {isEn
                        ? 'Waiting for live ESP32 samples…'
                        : 'ಲೈವ್ ESP32 ಮಾದರಿಗಳಿಗಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ…'}
                    </text>
                  )}
                </svg>
              </div>

              {/* Legend */}
              <div className="mt-2 flex flex-wrap items-center justify-center gap-6 text-xs text-[#5C665E]">
                <span className="inline-flex items-center gap-2">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full bg-[#227858]"
                    aria-hidden="true"
                  />
                  <span>
                    {isEn ? 'Slurry Temp (°C)' : 'ಸ್ಲರಿ ಉಷ್ಣಾಂಶ (°C)'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full bg-[#E5A922]"
                    aria-hidden="true"
                  />
                  <span>
                    {isEn ? 'Gas Level (%)' : 'ಅನಿಲ ಮಟ್ಟ (%)'}
                  </span>
                </span>
              </div>
            </div>
          )
        })()}

        {/* Weird-Situation Incident Log */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-stone-200/80 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/70 bg-stone-50/70 px-6 py-4">
            <div>
              <p className="text-xs font-medium tracking-wider text-stone-400 uppercase">
                {isEn ? 'Weird-Situation Incident Log' : 'ಅಸಹಜ ಘಟನೆಗಳ ದಾಖಲೆ'}
              </p>
              <p className="mt-0.5 text-xs text-[#5C665E]">
                {isEn
                  ? 'Records only verified sensor faults, rapid thermal drops, leaks, or contradictory states.'
                  : 'ಪರಿಶೀಲಿಸಿದ ಸೆನ್ಸರ್ ದೋಷಗಳು, ವೇಗದ ಉಷ್ಣಾಂಶ ಇಳಿಕೆ, ಸೋರಿಕೆ ಅಥವಾ ವಿರುದ್ಧ ಸ್ಥಿತಿಗಳನ್ನು ಮಾತ್ರ ದಾಖಲಿಸುತ್ತದೆ.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3.5 text-xs font-semibold text-[#18201B] shadow-xs transition-colors hover:border-stone-300"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {isEn ? 'Download CSV' : 'CSV ಡೌನ್‌ಲೋಡ್'}
            </button>
          </div>

          {incidentLog.length === 0 ? (
            <div className="px-6 py-8 text-center text-xs text-[#5C665E]">
              {isEn
                ? 'No verified anomalies or weird situations recorded yet.'
                : 'ಇನ್ನೂ ಯಾವುದೇ ಅಸಹಜ ಘಟನೆಗಳು ದಾಖಲಾಗಿಲ್ಲ.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-stone-200/70 bg-stone-50/40 text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
                    <th scope="col" className="px-5 py-3">
                      {isEn ? 'Timestamp' : 'ಸಮಯ'}
                    </th>
                    <th scope="col" className="px-5 py-3">
                      {isEn ? 'Fault Code' : 'ದೋಷ ಕೋಡ್'}
                    </th>
                    <th scope="col" className="px-5 py-3">
                      {isEn ? 'Sensor Snapshot' : 'ಸೆನ್ಸರ್ ಸ್ಥಿತಿ'}
                    </th>
                    <th scope="col" className="px-5 py-3">
                      {isEn ? 'Recommended Action' : 'ಶಿಫಾರಸು ಕ್ರಮ'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/70 text-xs">
                  {incidentLog.map((inc) => (
                    <tr
                      key={inc.id}
                      className="transition-colors hover:bg-stone-50/60"
                    >
                      <td className="px-5 py-3.5 font-mono font-semibold text-[#18201B] whitespace-nowrap">
                        {inc.timestamp}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                            inc.severity === 'critical'
                              ? 'bg-[#D95B43]/15 text-[#B8412B]'
                              : 'bg-[#E5A922]/15 text-[#8C6104]'
                          }`}
                        >
                          {inc.code}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[#5C665E]">
                        {inc.sensorSnapshot}
                      </td>
                      <td className="px-5 py-3.5 leading-relaxed text-[#18201B]">
                        {isEn ? inc.actionEn : inc.actionKn}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
