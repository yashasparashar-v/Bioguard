import type {
  LiveHardwareReading,
  PressureReading,
  TechnicianState,
  TemperatureProbe,
} from '../types/bioguard'
import { evaluateLiveHardwareReading } from '../engine/ruleEngine'
import {
  LAST_ORANGE_ALERT_STORAGE_KEY,
  LAST_RED_ALERT_STORAGE_KEY,
  ORANGE_ALERT_COOLDOWN_MS,
  RED_ALERT_COOLDOWN_MS,
  sendTelegramAnalysis,
} from '../utils/telegramAlert'

export interface HardwarePacket {
  deviceId: string
  firmwareVersion: string
  connected: boolean
  endpointLabel: string
  probes: TemperatureProbe[]
  pressure: PressureReading
  gasTankLevelPct?: number
  mqAdcRaw?: number
  sampleWindowMinutes?: number
  lastFedAt?: string | null
}

export type Esp32SystemStatus = 'NORMAL' | 'CHECK_ADJUST' | 'ACTION_NEEDED'

export interface TelemetryReading extends LiveHardwareReading {
  rawSlurryTempC: number
  rawGasTankLevelPct: number
  gasTankLevelPct: number
  mqAdcRaw: number
  rawMqAdc: number
  tempRateCPerHour: number
  sampleMinutes: number
  endpointLabel: string
  receivedAtMs: number
  systemStatus?: Esp32SystemStatus
  isTemperatureNull?: boolean
  connectionError?: string | null
  rawResponsePreview?: string | null
  lastRawResponse?: string | null
  lastError?: string | null
  resolvedUrl?: string
}

export interface HardwareAdapter {
  mode: 'demo' | 'esp32_local_wifi'
  isConnected: boolean
  endpointUrl: string
  fetchLatestPacket: () => Promise<HardwarePacket | null>
}

interface SimulatedTelemetryStep
  extends Omit<LiveHardwareReading, 'timestamp' | 'source'> {
  gasTankLevelPct: number
  mqAdcRaw: number
  sampleMinutes: number
}

const SIMULATED_SEQUENCE: SimulatedTelemetryStep[] = [
  {
    slurryTempC: 30.8,
    previousSlurryTempC: 30.7,
    tempTrend: 'flat',
    gasPressure: 'OK',
    pressureKpa: 1.48,
    taredBaselineKpa: 1.5,
    gasTankLevelPct: 78,
    mqAdcRaw: 2180,
    sampleMinutes: 30,
    lastFedAt: '07:45',
  },
  {
    // Subtle sensor jitter (±0.1°C, ±1% tank) smoothed out by deadband filter
    slurryTempC: 30.9,
    previousSlurryTempC: 30.8,
    tempTrend: 'flat',
    gasPressure: 'OK',
    pressureKpa: 1.47,
    taredBaselineKpa: 1.5,
    gasTankLevelPct: 77,
    mqAdcRaw: 2155,
    sampleMinutes: 30,
    lastFedAt: '07:45',
  },
  {
    // Rapid temperature drop (>1.5°C within 30 minutes)
    slurryTempC: 26.4,
    previousSlurryTempC: 28.2,
    tempTrend: 'down',
    gasPressure: 'OK',
    pressureKpa: 1.41,
    taredBaselineKpa: 1.5,
    gasTankLevelPct: 71,
    mqAdcRaw: 1960,
    sampleMinutes: 30,
    lastFedAt: '07:45',
  },
  {
    // Contradictory state: tank >85% while outlet pressure is LOW
    slurryTempC: 29.1,
    previousSlurryTempC: 29.0,
    tempTrend: 'flat',
    gasPressure: 'LOW',
    pressureKpa: 1.04,
    taredBaselineKpa: 1.5,
    gasTankLevelPct: 88,
    mqAdcRaw: 2910,
    sampleMinutes: 30,
    lastFedAt: '07:45',
  },
  {
    // Cold stall + depleted tank
    slurryTempC: 21.3,
    previousSlurryTempC: 23.1,
    tempTrend: 'down',
    gasPressure: 'LOW',
    pressureKpa: 0.96,
    taredBaselineKpa: 1.5,
    gasTankLevelPct: 14,
    mqAdcRaw: 740,
    sampleMinutes: 30,
    lastFedAt: '07:45',
  },
  {
    // Recovery rising trend
    slurryTempC: 24.8,
    previousSlurryTempC: 23.5,
    tempTrend: 'up',
    gasPressure: 'OK',
    pressureKpa: 1.44,
    taredBaselineKpa: 1.5,
    gasTankLevelPct: 62,
    mqAdcRaw: 1840,
    sampleMinutes: 30,
    lastFedAt: '12:10',
  },
]

function formatHHMM(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

function estimateTankPctFromPressure(
  currentKpa: number,
  taredBaselineKpa: number,
): number {
  const span = Math.max(0.2, taredBaselineKpa - 0.85)
  const ratio = (currentKpa - 0.85) / span
  return Math.max(8, Math.min(92, Math.round(ratio * 80)))
}

function estimateMqAdcFromTankPct(tankPct: number): number {
  return Math.max(1, Math.min(4094, Math.round(520 + (tankPct / 100) * 2600)))
}

function estimatePressureKpaFromMq(mqAdcRaw: number): number {
  const ratio = Math.max(0, Math.min(1, mqAdcRaw / 4095))
  if (ratio < 0.25) {
    // Low pressure range: 0.95 – 1.14 kPa (e.g. ~1.04 kPa when LOW)
    return Number((0.95 + (ratio / 0.25) * 0.19).toFixed(2))
  }
  // Normal pressure range: 1.24 – 1.54 kPa (e.g. ~1.48 kPa when OK)
  return Number((1.24 + ((ratio - 0.25) / 0.75) * 0.3).toFixed(2))
}

function estimateHypotheticalTankPctFromMq(mqAdcRaw: number): number {
  const ratio = Math.max(0, Math.min(1, mqAdcRaw / 4095))
  if (ratio < 0.25) {
    // Hypothetical reserve when pressure is LOW: ~25% (18–30%)
    return Math.round(18 + (ratio / 0.25) * 12)
  }
  // Hypothetical reserve when pressure is OK: ~65% (55–80%)
  return Math.round(55 + ((ratio - 0.25) / 0.75) * 25)
}

function computeRatePerHour(
  currentC: number,
  previousC: number,
  sampleMinutes: number,
): number {
  const hours = Math.max(1 / 60, sampleMinutes / 60)
  return Number(((currentC - previousC) / hours).toFixed(1))
}

export function isSensorFaultRaw(rawTempC: number, rawMqAdc: number): boolean {
  return rawTempC < -10 || rawTempC > 85 || rawMqAdc <= 0 || rawMqAdc >= 4095
}

/**
 * Ignores normal sensor jitter (±0.2°C on temperature, ±2% on MQ gas/tank)
 * so readings stay steady during normal operation, while immediately passing
 * through hard sensor faults.
 */
export function applyDeadbandSmoothing(
  raw: TelemetryReading,
  previous: TelemetryReading | null,
): TelemetryReading {
  if (!previous || isSensorFaultRaw(raw.rawSlurryTempC, raw.rawMqAdc)) {
    return raw
  }

  const tempDiff = Math.abs(raw.rawSlurryTempC - previous.slurryTempC)
  const slurryTempC =
    tempDiff <= 0.2 ? previous.slurryTempC : raw.rawSlurryTempC

  const tankDiff = Math.abs(raw.rawGasTankLevelPct - previous.gasTankLevelPct)
  const mqDiffPct = (Math.abs(raw.rawMqAdc - previous.mqAdcRaw) / 4095) * 100

  const gasTankLevelPct =
    tankDiff <= 2 ? previous.gasTankLevelPct : raw.rawGasTankLevelPct
  const mqAdcRaw =
    tankDiff <= 2 && mqDiffPct <= 2 ? previous.mqAdcRaw : raw.rawMqAdc
  const pressureKpa =
    tankDiff <= 2 && mqDiffPct <= 2 ? previous.pressureKpa : raw.pressureKpa
  const gasPressure =
    tankDiff <= 2 && mqDiffPct <= 2 ? previous.gasPressure : raw.gasPressure

  const delta = slurryTempC - raw.previousSlurryTempC
  const tempTrend = delta >= 0.3 ? 'up' : delta <= -0.3 ? 'down' : 'flat'

  return {
    ...raw,
    slurryTempC,
    tempTrend,
    gasTankLevelPct,
    mqAdcRaw,
    pressureKpa,
    gasPressure,
    tempRateCPerHour: computeRatePerHour(
      slurryTempC,
      raw.previousSlurryTempC,
      raw.sampleMinutes,
    ),
  }
}

export const DEFAULT_ESP32_ENDPOINT = '/esp32/data'
export const DIRECT_ESP32_URL = 'http://10.85.209.175/data'
export const ESP32_HOST_LABEL = '10.85.209.175/data'
export const ESP32_POLL_INTERVAL_MS = 2000
export const TECHNICIAN_POLL_INTERVAL_MS = 2000
export const ESP32_URL_STORAGE_KEY = 'bioguard_esp32_url'

function isLegacyRootEsp32Url(url: string): boolean {
  const normalized = url.trim().replace(/\/+$/, '')
  return (
    normalized === 'http://10.85.209.175' ||
    normalized === 'https://10.85.209.175' ||
    normalized === '/esp32'
  )
}

export function clearStaleSavedEsp32Urls(): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  for (const key of [ESP32_URL_STORAGE_KEY, 'esp32Url', 'esp32_url']) {
    const saved = window.localStorage.getItem(key)
    if (saved && isLegacyRootEsp32Url(saved)) {
      if (key === ESP32_URL_STORAGE_KEY) {
        window.localStorage.setItem(key, DIRECT_ESP32_URL)
      } else {
        window.localStorage.removeItem(key)
      }
    }
  }
}

export function getSavedOrDefaultEsp32Url(): string {
  clearStaleSavedEsp32Urls()
  if (typeof window !== 'undefined' && window.localStorage) {
    const saved = window.localStorage.getItem(ESP32_URL_STORAGE_KEY)
    if (saved && saved.trim() && !isLegacyRootEsp32Url(saved)) {
      return saved.trim()
    }
  }
  return DIRECT_ESP32_URL
}

/**
 * Modular hardware adapter for local Wi-Fi ESP32 telemetry.
 * Attempts to read JSON telemetry from `/esp32/data` (proxied to 10.85.209.175/data)
 * or an editable URL override, falling back cleanly to simulated data when offline.
 */
export const esp32LocalWifiAdapter: HardwareAdapter = {
  mode: 'esp32_local_wifi',
  isConnected: false,
  endpointUrl: DIRECT_ESP32_URL,
  async fetchLatestPacket(): Promise<HardwarePacket | null> {
    if (typeof fetch === 'undefined') return null
    const controller = new AbortController()
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 6000)
    try {
      const res = await fetch(this.endpointUrl, {
        signal: controller.signal,
        cache: 'no-store',
      })
      if (!res.ok) return null
      const data = (await res.json()) as Partial<HardwarePacket>
      if (!data.probes?.length || !data.pressure) return null
      return data as HardwarePacket
    } catch {
      return null
    } finally {
      globalThis.clearTimeout(timeoutId)
    }
  },
}

function readNumericField(
  obj: Record<string, unknown>,
  keys: string[],
): number | undefined {
  const lowerMap = new Map<string, unknown>()
  for (const [k, v] of Object.entries(obj)) {
    lowerMap.set(k.toLowerCase(), v)
  }
  for (const key of keys) {
    const raw = obj[key] ?? lowerMap.get(key.toLowerCase())
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw
    if (typeof raw === 'string' && raw.trim() !== '') {
      const parsed = Number(raw)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return undefined
}

function resolveEndpointLabel(endpoint: string): string {
  const trimmed = endpoint.trim()
  if (
    !trimmed ||
    trimmed.startsWith('/esp32') ||
    trimmed.includes('10.85.209.175')
  ) {
    return ESP32_HOST_LABEL
  }
  try {
    const parsed = new URL(trimmed)
    return `${parsed.host}${parsed.pathname === '/' ? '' : parsed.pathname}`
  } catch {
    return trimmed
  }
}

function parseSystemStatus(raw: unknown): Esp32SystemStatus | undefined {
  if (typeof raw !== 'string') return undefined
  const normalized = raw.trim().toUpperCase()
  if (normalized === 'NORMAL') return 'NORMAL'
  if (normalized === 'CHECK_ADJUST') return 'CHECK_ADJUST'
  if (normalized === 'ACTION_NEEDED') return 'ACTION_NEEDED'
  return undefined
}

function buildHardwareTelemetry(args: {
  slurryTempC: number
  previousSlurryTempC: number
  gasTankLevelPct: number
  mqAdcRaw: number
  pressureKpa: number
  taredBaselineKpa: number
  gasPressure: 'OK' | 'LOW'
  sampleMinutes: number
  endpointLabel: string
  lastFedAt: string | null
  timestamp: string
  receivedAtMs: number
  systemStatus?: Esp32SystemStatus
  isTemperatureNull?: boolean
}): TelemetryReading {
  const delta = args.slurryTempC - args.previousSlurryTempC
  const tempTrend = delta >= 0.3 ? 'up' : delta <= -0.3 ? 'down' : 'flat'

  return {
    slurryTempC: args.slurryTempC,
    rawSlurryTempC: args.slurryTempC,
    previousSlurryTempC: args.previousSlurryTempC,
    tempTrend,
    gasPressure: args.gasPressure,
    pressureKpa: args.pressureKpa,
    taredBaselineKpa: args.taredBaselineKpa,
    gasTankLevelPct: args.gasTankLevelPct,
    rawGasTankLevelPct: args.gasTankLevelPct,
    mqAdcRaw: args.mqAdcRaw,
    rawMqAdc: args.mqAdcRaw,
    tempRateCPerHour: computeRatePerHour(
      args.slurryTempC,
      args.previousSlurryTempC,
      args.sampleMinutes,
    ),
    sampleMinutes: args.sampleMinutes,
    endpointLabel: args.endpointLabel,
    lastFedAt: args.lastFedAt,
    timestamp: args.timestamp,
    receivedAtMs: args.receivedAtMs,
    systemStatus: args.systemStatus,
    isTemperatureNull: args.isTemperatureNull,
    source: 'hardware',
  }
}

function parseJsonTelemetry(
  rawJson: unknown,
  previous: TelemetryReading | null,
  endpointLabel: string,
  nowStamp: string,
  receivedAtMs: number,
): TelemetryReading | null {
  if (!rawJson || typeof rawJson !== 'object' || Array.isArray(rawJson)) {
    return null
  }
  const rootObj = rawJson as Record<string, unknown>
  if (rootObj.connected === false) return null

  const nestedCandidate =
    rootObj.data && typeof rootObj.data === 'object' && !Array.isArray(rootObj.data)
      ? (rootObj.data as Record<string, unknown>)
      : rootObj.sensors &&
          typeof rootObj.sensors === 'object' &&
          !Array.isArray(rootObj.sensors)
        ? (rootObj.sensors as Record<string, unknown>)
        : null
  const obj = nestedCandidate ? { ...rootObj, ...nestedCandidate } : rootObj

  const packet = obj as Partial<HardwarePacket>
  if (Array.isArray(packet.probes) && packet.probes.length > 0) {
    const core =
      packet.probes.find((p) => p.id === 'slurry_core') ?? packet.probes[0]
    const pressureObj = packet.pressure
    const taredBaselineKpa = pressureObj?.taredBaselineKpa ?? 1.5
    const currentKpa = pressureObj?.currentKpa ?? 1.45
    const pressureDrop = taredBaselineKpa - currentKpa
    const tankPct =
      typeof packet.gasTankLevelPct === 'number'
        ? Math.max(0, Math.min(100, Math.round(packet.gasTankLevelPct)))
        : estimateTankPctFromPressure(currentKpa, taredBaselineKpa)
    const mqAdcRaw =
      typeof packet.mqAdcRaw === 'number'
        ? Math.max(0, Math.min(4095, Math.round(packet.mqAdcRaw)))
        : estimateMqAdcFromTankPct(tankPct)

    return buildHardwareTelemetry({
      slurryTempC: core.valueC,
      previousSlurryTempC:
        core.previousWindowC ?? previous?.rawSlurryTempC ?? core.valueC,
      gasTankLevelPct: tankPct,
      mqAdcRaw,
      pressureKpa: currentKpa,
      taredBaselineKpa,
      gasPressure: pressureDrop >= 0.3 ? 'LOW' : 'OK',
      sampleMinutes: Math.max(1, packet.sampleWindowMinutes ?? 30),
      endpointLabel: packet.endpointLabel || endpointLabel,
      lastFedAt: packet.lastFedAt ?? null,
      timestamp: core.timestamp || nowStamp,
      receivedAtMs,
    })
  }

  const tempVal = readNumericField(obj, [
    'slurryTempC',
    'slurry_temp',
    'slurry_temp_c',
    'tempC',
    'temperature',
    'temp',
    'temp_c',
    'temp1',
    'ds18b20',
    't',
  ])
  const tankVal = readNumericField(obj, [
    'gasTankLevelPct',
    'gas_tank_level_pct',
    'gasLevel',
    'gas_level',
    'gasPct',
    'gas_pct',
    'tankLevel',
    'tank_level',
    'gasPercent',
    'gas_percent',
    'tankPct',
    'tank_pct',
    'tank',
  ])
  const mqVal = readNumericField(obj, [
    'mqAdcRaw',
    'mq_adc_raw',
    'mqRawAdc',
    'mq_raw_adc',
    'mqAdc',
    'mq_adc',
    'mqRaw',
    'mq_raw',
    'mqValue',
    'mq_value',
    'adc',
    'mq',
    'mq4',
    'mq2',
    'mq135',
  ])
  const gasFallbackVal = readNumericField(obj, ['gas'])
  const kpaVal = readNumericField(obj, ['pressureKpa', 'pressure_kpa', 'kpa', 'pressure'])

  const ppmVal = readNumericField(obj, ['ppm', 'gasPpm', 'ch4Ppm', 'methanePpm'])

  if (
    tempVal === undefined &&
    tankVal === undefined &&
    mqVal === undefined &&
    gasFallbackVal === undefined &&
    kpaVal === undefined &&
    ppmVal === undefined
  ) {
    return null
  }

  const hasNullTemperature = obj.temperature === null || obj.slurryTempC === null
  const slurryTempC =
    tempVal !== undefined
      ? tempVal
      : hasNullTemperature
        ? (previous?.rawSlurryTempC ?? 0)
        : (previous?.rawSlurryTempC ?? 30.0)
  const prevTemp =
    readNumericField(obj, ['previousSlurryTempC', 'prevTempC']) ??
    previous?.rawSlurryTempC ??
    slurryTempC

  const taredBaselineKpa =
    readNumericField(obj, ['taredBaselineKpa', 'baselineKpa']) ?? 1.5

  // Map data.gas directly to mqRawAdc (0-4095) when using {"temperature": ..., "gas": number}
  let mqAdcRaw: number
  if (mqVal !== undefined) {
    mqAdcRaw = Math.max(0, Math.min(4095, Math.round(mqVal)))
  } else if (gasFallbackVal !== undefined) {
    mqAdcRaw = Math.max(0, Math.min(4095, Math.round(gasFallbackVal)))
  } else if (ppmVal !== undefined) {
    mqAdcRaw = Math.max(
      1,
      Math.min(4094, Math.round(520 + Math.min(1, ppmVal / 2000) * 2600)),
    )
  } else if (tankVal !== undefined) {
    mqAdcRaw = estimateMqAdcFromTankPct(tankVal)
  } else {
    mqAdcRaw = estimateMqAdcFromTankPct(50)
  }

  let gasTankLevelPct: number
  if (tankVal !== undefined) {
    gasTankLevelPct = Math.max(0, Math.min(100, Math.round(tankVal)))
  } else if (mqVal !== undefined || gasFallbackVal !== undefined) {
    gasTankLevelPct = estimateHypotheticalTankPctFromMq(mqAdcRaw)
  } else if (ppmVal !== undefined) {
    gasTankLevelPct = Math.max(5, Math.min(100, Math.round((ppmVal / 2000) * 100)))
  } else if (kpaVal !== undefined) {
    gasTankLevelPct = estimateTankPctFromPressure(kpaVal, taredBaselineKpa)
  } else {
    gasTankLevelPct = previous?.rawGasTankLevelPct ?? 65
  }

  const pressureKpa =
    kpaVal ?? estimatePressureKpaFromMq(mqAdcRaw)
  const rawPressureStr =
    typeof obj.gasPressure === 'string'
      ? obj.gasPressure
      : typeof obj.gas_pressure === 'string'
        ? obj.gas_pressure
        : typeof obj.pressureState === 'string'
          ? obj.pressureState
          : typeof obj.pressure_state === 'string'
            ? obj.pressure_state
            : typeof obj.pressure === 'string'
              ? obj.pressure
              : null

  const systemStatus = parseSystemStatus(
    obj.system_status ?? obj.systemStatus,
  )

  const gasPressure: 'OK' | 'LOW' = rawPressureStr
    ? /low|weak|drop/i.test(rawPressureStr)
      ? 'LOW'
      : 'OK'
    : systemStatus === 'NORMAL'
      ? 'OK'
      : pressureKpa < 1.2
        ? 'LOW'
        : 'OK'

  return buildHardwareTelemetry({
    slurryTempC,
    previousSlurryTempC: prevTemp,
    gasTankLevelPct,
    mqAdcRaw,
    pressureKpa,
    taredBaselineKpa,
    gasPressure,
    sampleMinutes: Math.max(
      1,
      readNumericField(obj, ['sampleMinutes', 'sampleWindowMinutes']) ?? 30,
    ),
    endpointLabel,
    lastFedAt: typeof obj.lastFedAt === 'string' ? obj.lastFedAt : null,
    timestamp:
      typeof obj.timestamp === 'string' && obj.timestamp.trim()
        ? obj.timestamp
        : nowStamp,
    receivedAtMs,
    systemStatus,
    isTemperatureNull: hasNullTemperature,
  })
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/&deg;|&#176;/gi, '°')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseHtmlTelemetry(
  html: string,
  previous: TelemetryReading | null,
  endpointLabel: string,
  nowStamp: string,
  receivedAtMs: number,
): TelemetryReading | null {
  // Ignore SPA fallback shells (e.g. Vite index.html when proxy is absent)
  if (/<div\s+id=["']root["']|<script\s+type=["']module["']/i.test(html)) {
    return null
  }

  const cleanText = stripHtmlToText(html)
  if (!cleanText) return null

  // Remove chip identifiers (ESP32, MQ2/MQ4/MQ135, MAX7219, CH4) before fallback number extraction
  const sanitizedForNums = cleanText.replace(
    /\b(?:ESP32|MQ-?\d+|MAX7219|DS18B20|CH4)\b/gi,
    ' ',
  )
  const nums =
    sanitizedForNums.match(/-?\d+(\.\d+)?/g)?.map(Number).filter(Number.isFinite) ??
    cleanText.match(/-?\d+(\.\d+)?/g)?.map(Number).filter(Number.isFinite) ??
    []

  const tempMatch =
    cleanText.match(
      /(?:slurry\s*)?temp(?:erature)?[^-\d]{0,24}(-?\d+(?:\.\d+)?)\s*(?:°?\s*c)?/i,
    ) ??
    cleanText.match(/(-?\d+(?:\.\d+)?)\s*°\s*c\b/i) ??
    cleanText.match(/(-?\d+(?:\.\d+)?)\s*\bC\b/)
  const labeledTemp = tempMatch ? Number(tempMatch[1]) : undefined
  const fallbackTemp =
    nums.find((n) => n >= 10 && n <= 60) ??
    (nums.length > 0 ? nums[0] : undefined)
  const extractedTemp =
    labeledTemp !== undefined && Number.isFinite(labeledTemp)
      ? labeledTemp
      : fallbackTemp

  const pressureStateMatch = cleanText.match(
    /(?:gas\s*)?pressure[^a-z0-9]{0,16}(low|ok|good|normal)/i,
  )
  const kpaMatch =
    cleanText.match(/pressure[^-\d]{0,20}(\d+(?:\.\d+)?)\s*kpa\b/i) ??
    cleanText.match(/(\d+(?:\.\d+)?)\s*kpa\b/i)
  const pctMatch =
    cleanText.match(
      /(?:gas(?:\s*(?:tank|level))?|tank|mq(?:-\d+)?|level)[^0-9]{0,24}(\d+(?:\.\d+)?)\s*%/i,
    ) ?? cleanText.match(/(\d+(?:\.\d+)?)\s*%/)
  const mqAdcMatch = cleanText.match(
    /(?:mq(?:-\d+)?(?:\s*(?:raw|adc|val(?:ue)?))?|adc|gas\s*(?:raw|val(?:ue)?))[^0-9]{0,20}(\d{1,4})\b/i,
  )
  const ppmMatch = cleanText.match(
    /(?:(?:gas|mq(?:-\d+)?|ch4|methane)[^0-9]{0,20})?(\d+(?:\.\d+)?)\s*ppm\b/i,
  )

  const extractedKpa = kpaMatch ? Number(kpaMatch[1]) : undefined
  const extractedPct = pctMatch ? Number(pctMatch[1]) : undefined
  const extractedAdc = mqAdcMatch ? Number(mqAdcMatch[1]) : undefined
  const extractedPpm = ppmMatch ? Number(ppmMatch[1]) : undefined

  // Fallback second numeric reading for Gas/MQ if no explicit label/unit matched
  const secondNum =
    extractedPct === undefined &&
    extractedAdc === undefined &&
    extractedPpm === undefined
      ? nums.find((n) => n !== extractedTemp) ??
        (nums.length > 1 ? nums[1] : undefined)
      : undefined

  if (
    (extractedTemp === undefined || !Number.isFinite(extractedTemp)) &&
    extractedPct === undefined &&
    extractedAdc === undefined &&
    extractedPpm === undefined &&
    extractedKpa === undefined &&
    secondNum === undefined &&
    !pressureStateMatch
  ) {
    return null
  }

  const slurryTempC =
    extractedTemp !== undefined && Number.isFinite(extractedTemp)
      ? extractedTemp
      : (previous?.rawSlurryTempC ?? 0)
  const previousSlurryTempC = previous?.rawSlurryTempC ?? slurryTempC

  let mqAdcRaw: number
  if (extractedAdc !== undefined && Number.isFinite(extractedAdc)) {
    mqAdcRaw = Math.max(0, Math.min(4095, Math.round(extractedAdc)))
  } else if (extractedPpm !== undefined && Number.isFinite(extractedPpm)) {
    mqAdcRaw = Math.max(
      1,
      Math.min(4094, Math.round(520 + Math.min(1, extractedPpm / 2000) * 2600)),
    )
  } else if (extractedPct !== undefined && Number.isFinite(extractedPct)) {
    mqAdcRaw = estimateMqAdcFromTankPct(extractedPct)
  } else if (secondNum !== undefined && Number.isFinite(secondNum)) {
    mqAdcRaw =
      secondNum > 100
        ? Math.max(0, Math.min(4095, Math.round(secondNum)))
        : estimateMqAdcFromTankPct(secondNum)
  } else {
    mqAdcRaw = previous?.rawMqAdc ?? 0
  }

  let gasTankLevelPct: number
  if (extractedPct !== undefined && Number.isFinite(extractedPct)) {
    gasTankLevelPct = Math.max(0, Math.min(100, Math.round(extractedPct)))
  } else if (extractedAdc !== undefined && Number.isFinite(extractedAdc)) {
    gasTankLevelPct = Math.max(
      0,
      Math.min(100, Math.round((mqAdcRaw / 4095) * 100)),
    )
  } else if (extractedPpm !== undefined && Number.isFinite(extractedPpm)) {
    gasTankLevelPct = Math.max(
      5,
      Math.min(100, Math.round((extractedPpm / 2000) * 100)),
    )
  } else if (secondNum !== undefined && Number.isFinite(secondNum)) {
    gasTankLevelPct =
      secondNum <= 100
        ? Math.max(0, Math.min(100, Math.round(secondNum)))
        : Math.max(0, Math.min(100, Math.round((mqAdcRaw / 4095) * 100)))
  } else if (extractedKpa !== undefined && Number.isFinite(extractedKpa)) {
    gasTankLevelPct = estimateTankPctFromPressure(extractedKpa, 1.5)
  } else {
    gasTankLevelPct = previous?.rawGasTankLevelPct ?? 50
  }

  const pressureKpa =
    extractedKpa !== undefined && Number.isFinite(extractedKpa)
      ? extractedKpa
      : pressureStateMatch && /low/i.test(pressureStateMatch[1])
        ? 1.04
        : estimatePressureKpaFromMq(mqAdcRaw)

  const gasPressure: 'OK' | 'LOW' = pressureStateMatch
    ? /low/i.test(pressureStateMatch[1])
      ? 'LOW'
      : 'OK'
    : extractedKpa !== undefined && Number.isFinite(extractedKpa)
      ? 1.5 - extractedKpa >= 0.3
        ? 'LOW'
        : 'OK'
      : gasTankLevelPct < 25
        ? 'LOW'
        : 'OK'

  return buildHardwareTelemetry({
    slurryTempC,
    previousSlurryTempC,
    gasTankLevelPct,
    mqAdcRaw,
    pressureKpa,
    taredBaselineKpa: 1.5,
    gasPressure,
    sampleMinutes: 30,
    endpointLabel,
    lastFedAt: null,
    timestamp: nowStamp,
    receivedAtMs,
  })
}

interface FetchAttemptOutcome {
  telemetry: TelemetryReading | null
  error: string | null
  rawResponsePreview: string | null
  attemptedUrl: string
}

async function tryFetchEsp32Target(
  target: string,
  previous: TelemetryReading | null,
  nowStamp: string,
  receivedAtMs: number,
  extraHeaders?: Record<string, string>,
  displayLabel?: string,
): Promise<FetchAttemptOutcome> {
  if (typeof fetch === 'undefined') {
    return {
      telemetry: null,
      error: 'Fetch API unavailable',
      rawResponsePreview: null,
      attemptedUrl: target,
    }
  }

  const endpointLabel = displayLabel || resolveEndpointLabel(target)
  const controller = new AbortController()
  const timeoutMs = 6000
  let timedOut = false
  const timeoutId = globalThis.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  try {
    const res = await fetch(target, {
      signal: controller.signal,
      cache: 'no-store',
      headers: extraHeaders,
    })
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase()
    const clonedForText = res.clone()
    const bodyText = await clonedForText.text()
    console.log('[ESP32 RAW]', bodyText)
    const rawResponsePreview = bodyText ? bodyText.slice(0, 2000) : null

    if (!res.ok) {
      return {
        telemetry: null,
        error: `HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''} (${target})`,
        rawResponsePreview,
        attemptedUrl: target,
      }
    }

    const trimmed = bodyText.trim()
    if (!trimmed) {
      return {
        telemetry: null,
        error: `Empty response from ${target}`,
        rawResponsePreview: null,
        attemptedUrl: target,
      }
    }

    if (
      contentType.includes('application/json') ||
      trimmed.startsWith('{') ||
      trimmed.startsWith('[')
    ) {
      try {
        const parsed = (await res.json()) as unknown
        const jsonTelemetry = parseJsonTelemetry(
          parsed,
          previous,
          endpointLabel,
          nowStamp,
          receivedAtMs,
        )
        if (jsonTelemetry) {
          return {
            telemetry: {
              ...jsonTelemetry,
              connectionError: null,
              lastError: null,
              rawResponsePreview,
              lastRawResponse: rawResponsePreview,
              resolvedUrl: target,
            },
            error: null,
            rawResponsePreview,
            attemptedUrl: target,
          }
        }
      } catch {
        // Fall through to flexible text/number parser on HTTP 200 OK
      }
    }

    const htmlTelemetry = parseHtmlTelemetry(
      bodyText,
      previous,
      endpointLabel,
      nowStamp,
      receivedAtMs,
    )
    if (htmlTelemetry) {
      return {
        telemetry: {
          ...htmlTelemetry,
          connectionError: null,
          lastError: null,
          rawResponsePreview,
          lastRawResponse: rawResponsePreview,
          resolvedUrl: target,
        },
        error: null,
        rawResponsePreview,
        attemptedUrl: target,
      }
    }

    // Do NOT overwrite real HTTP 200 OK ESP32 responses with fake simulator values
    const isSpaShell = /<div\s+id=["']root["']|<script\s+type=["']module["']/i.test(bodyText)
    if (!isSpaShell) {
      const cleanPreview = stripHtmlToText(bodyText).slice(0, 120)
      return {
        telemetry: {
          ...buildHardwareTelemetry({
            slurryTempC: previous?.rawSlurryTempC ?? 0,
            previousSlurryTempC: previous?.rawSlurryTempC ?? 0,
            gasTankLevelPct: previous?.rawGasTankLevelPct ?? 0,
            mqAdcRaw: previous?.rawMqAdc ?? 0,
            pressureKpa: previous?.pressureKpa ?? 1.5,
            taredBaselineKpa: 1.5,
            gasPressure: 'OK',
            sampleMinutes: 30,
            endpointLabel,
            lastFedAt: null,
            timestamp: nowStamp,
            receivedAtMs,
          }),
          connectionError: cleanPreview
            ? `200 OK (no numeric fields found in: ${cleanPreview})`
            : '200 OK (empty text)',
          lastError: null,
          rawResponsePreview,
          lastRawResponse: rawResponsePreview,
          resolvedUrl: target,
        },
        error: null,
        rawResponsePreview,
        attemptedUrl: target,
      }
    }

    return {
      telemetry: null,
      error: `Proxy inactive: received SPA index.html from ${target}`,
      rawResponsePreview,
      attemptedUrl: target,
    }
  } catch (err) {
    const reason = timedOut
      ? `Fetch timeout (${timeoutMs}ms) from ${target}`
      : `Fetch error (${err instanceof Error ? err.message : 'network/CORS'})`
    return {
      telemetry: null,
      error: reason,
      rawResponsePreview: null,
      attemptedUrl: target,
    }
  } finally {
    globalThis.clearTimeout(timeoutId)
  }
}

async function fetchEsp32WithFallback(
  endpointUrl: string,
  previous: TelemetryReading | null,
  nowStamp: string,
  receivedAtMs: number,
): Promise<FetchAttemptOutcome> {
  const inputUrl = endpointUrl.trim() || DIRECT_ESP32_URL
  const displayLabel = resolveEndpointLabel(inputUrl)

  if (/^https?:\/\//i.test(inputUrl)) {
    try {
      const parsed = new URL(inputUrl)
      const pathPart = parsed.pathname === '/' ? '' : parsed.pathname
      const proxyTarget = `/esp32${pathPart}${parsed.search}`
      const proxyHeaders = { 'x-esp32-origin': parsed.origin }

      const proxyAttempt = await tryFetchEsp32Target(
        proxyTarget,
        previous,
        nowStamp,
        receivedAtMs,
        proxyHeaders,
        displayLabel,
      )
      if (proxyAttempt.telemetry) return proxyAttempt

      const directAttempt = await tryFetchEsp32Target(
        inputUrl,
        previous,
        nowStamp,
        receivedAtMs,
        undefined,
        displayLabel,
      )
      if (directAttempt.telemetry) return directAttempt

      return {
        telemetry: null,
        error: `${proxyAttempt.error}; Direct fallback: ${directAttempt.error}`,
        rawResponsePreview:
          directAttempt.rawResponsePreview ?? proxyAttempt.rawResponsePreview,
        attemptedUrl: directAttempt.attemptedUrl,
      }
    } catch {
      // Fall through to direct fetch if URL construction fails
    }
  }

  const firstAttempt = await tryFetchEsp32Target(
    inputUrl,
    previous,
    nowStamp,
    receivedAtMs,
    undefined,
    displayLabel,
  )
  if (firstAttempt.telemetry) return firstAttempt

  if (inputUrl.startsWith('/esp32')) {
    const directAttempt = await tryFetchEsp32Target(
      DIRECT_ESP32_URL,
      previous,
      nowStamp,
      receivedAtMs,
      undefined,
      displayLabel,
    )
    if (directAttempt.telemetry) return directAttempt
    return {
      telemetry: null,
      error: `${firstAttempt.error}; Direct fallback: ${directAttempt.error}`,
      rawResponsePreview:
        directAttempt.rawResponsePreview ?? firstAttempt.rawResponsePreview,
      attemptedUrl: directAttempt.attemptedUrl,
    }
  }

  return firstAttempt
}

let lastLiveTechState: TechnicianState | null = null
const alertMemoryTs: Record<string, number | null> = {
  [LAST_ORANGE_ALERT_STORAGE_KEY]: null,
  [LAST_RED_ALERT_STORAGE_KEY]: null,
}

function getLastAlertTs(storageKey: string): number | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    const raw = window.localStorage.getItem(storageKey)
    if (raw) {
      const parsed = Number(raw)
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed
      }
    }
    return null
  }
  return alertMemoryTs[storageKey] ?? null
}

function saveLastAlertTs(storageKey: string, ts: number): void {
  alertMemoryTs[storageKey] = ts
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(storageKey, String(ts))
  }
}

function clearAllAlertLocks(): void {
  alertMemoryTs[LAST_ORANGE_ALERT_STORAGE_KEY] = null
  alertMemoryTs[LAST_RED_ALERT_STORAGE_KEY] = null
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(LAST_ORANGE_ALERT_STORAGE_KEY)
    window.localStorage.removeItem(LAST_RED_ALERT_STORAGE_KEY)
  }
}

function maybeDispatchLiveTelegramAlert(reading: TelemetryReading): void {
  if (reading.source !== 'hardware') return

  const evalResult = evaluateLiveHardwareReading({
    reading,
    previousState: lastLiveTechState,
    stoveSession: { active: false, startedAt: null, expiresAt: null },
  })
  lastLiveTechState = evalResult.technicianState

  const ledColor: 'green' | 'yellow' | 'red' =
    evalResult.farmerStatus === 'RED'
      ? 'red'
      : evalResult.farmerStatus === 'YELLOW'
        ? 'yellow'
        : 'green'

  if (
    ledColor === 'green' &&
    reading.rawSlurryTempC > 27.0 &&
    evalResult.gasAvailability === 'GOOD'
  ) {
    if (
      getLastAlertTs(LAST_ORANGE_ALERT_STORAGE_KEY) !== null ||
      getLastAlertTs(LAST_RED_ALERT_STORAGE_KEY) !== null
    ) {
      console.log(
        '[BIOGUARD Telegram] State GREEN (> 27.0°C), clearing alert cooldown locks',
      )
    }
    clearAllAlertLocks()
    return
  }

  if (ledColor !== 'yellow' && ledColor !== 'red') {
    return
  }

  const storageKey =
    ledColor === 'red'
      ? LAST_RED_ALERT_STORAGE_KEY
      : LAST_ORANGE_ALERT_STORAGE_KEY
  const cooldownMs =
    ledColor === 'red' ? RED_ALERT_COOLDOWN_MS : ORANGE_ALERT_COOLDOWN_MS

  const now = Date.now()
  const lastAlertTs = getLastAlertTs(storageKey)
  if (lastAlertTs !== null && now - lastAlertTs < cooldownMs) {
    console.log(
      `[BIOGUARD Telegram] Cooldown active for ${ledColor.toUpperCase()} (${storageKey}), skipping`,
    )
    return
  }

  // Persist timestamp BEFORE awaiting fetch so it never double-fires
  saveLastAlertTs(storageKey, now)
  console.log(
    `[BIOGUARD Telegram] Triggering ${ledColor.toUpperCase()} auto-alert (temp=${reading.rawSlurryTempC.toFixed(1)}°C, gas=${reading.rawMqAdc})`,
  )

  void sendTelegramAnalysis({
    farmerStatus: evalResult.farmerStatus,
    slurryTempC: reading.rawSlurryTempC,
    mqRawAdc: reading.rawMqAdc,
    gasTankLevelPct: reading.gasTankLevelPct,
    diagnosis: evalResult.whyEn,
    recommendedAction: evalResult.actionEn,
    source: reading.source,
    timestamp: reading.timestamp,
  })
}

export async function readTelemetryReading(
  stepIndex: number,
  endpointOverride?: string,
  previousReading?: TelemetryReading | null,
): Promise<TelemetryReading> {
  const nowStamp = formatHHMM()
  const receivedAtMs = Date.now()
  const targetEndpoint =
    endpointOverride?.trim() || esp32LocalWifiAdapter.endpointUrl

  const outcome = await fetchEsp32WithFallback(
    targetEndpoint,
    previousReading ?? null,
    nowStamp,
    receivedAtMs,
  )
  if (outcome.telemetry) {
    maybeDispatchLiveTelegramAlert(outcome.telemetry)
    return outcome.telemetry
  }

  const sim = SIMULATED_SEQUENCE[stepIndex % SIMULATED_SEQUENCE.length]
  return {
    ...sim,
    rawSlurryTempC: sim.slurryTempC,
    rawGasTankLevelPct: sim.gasTankLevelPct,
    rawMqAdc: sim.mqAdcRaw,
    tempRateCPerHour: computeRatePerHour(
      sim.slurryTempC,
      sim.previousSlurryTempC,
      sim.sampleMinutes,
    ),
    endpointLabel: resolveEndpointLabel(targetEndpoint),
    timestamp: nowStamp,
    receivedAtMs,
    source: 'simulator',
    connectionError: outcome.error,
    lastError: outcome.error,
    rawResponsePreview: outcome.rawResponsePreview,
    lastRawResponse: outcome.rawResponsePreview,
    resolvedUrl: outcome.attemptedUrl,
  }
}

export async function readLiveHardwareReading(
  stepIndex: number,
  endpointOverride?: string,
): Promise<LiveHardwareReading> {
  return readTelemetryReading(stepIndex, endpointOverride)
}
