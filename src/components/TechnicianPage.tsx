import { useEffect } from 'react'
import { Download } from 'lucide-react'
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

export interface TelemetryHistoryPoint {
  timeLabel: string
  slurryC: number
  gasTankPct: number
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
  telemetryHistory,
  incidentLog,
  liveHardwareMode,
  onToggleLiveHardware,
  esp32Url = DIRECT_ESP32_URL,
  onChangeEsp32Url,
}: TechnicianPageProps) {
  const isEn = language === 'en'
  const hasAnomaly = activeAnomalies.length > 0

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

        {/* Live Trend Chart (Recharts) */}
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
            <span className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-[#5C665E]">
              {telemetryHistory.length}{' '}
              {isEn ? 'samples' : 'ಮಾದರಿಗಳು'}
            </span>
          </div>

          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart
                data={telemetryHistory}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid stroke="#DDE2DA" strokeDasharray="3 3" />
                <XAxis
                  dataKey="timeLabel"
                  tick={{ fontSize: 11, fill: '#5C665E' }}
                />
                <YAxis
                  yAxisId="temp"
                  domain={[0, 45]}
                  unit="°C"
                  tick={{ fontSize: 11, fill: '#227858' }}
                />
                <YAxis
                  yAxisId="gas"
                  orientation="right"
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fontSize: 11, fill: '#B7791F' }}
                />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  yAxisId="temp"
                  type="monotone"
                  dataKey="slurryC"
                  name={isEn ? 'Slurry Temp (°C)' : 'ಸ್ಲರಿ ಉಷ್ಣಾಂಶ (°C)'}
                  stroke="#227858"
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="gas"
                  type="monotone"
                  dataKey="gasTankPct"
                  name={isEn ? 'Gas Level (%)' : 'ಅನಿಲ ಮಟ್ಟ (%)'}
                  stroke="#E5A922"
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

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
