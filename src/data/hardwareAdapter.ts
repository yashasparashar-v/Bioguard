import type {
  LiveHardwareReading,
  PressureReading,
  TemperatureProbe,
} from '../types/bioguard'

export interface HardwarePacket {
  deviceId: string
  firmwareVersion: string
  connected: boolean
  endpointLabel: string
  probes: TemperatureProbe[]
  pressure: PressureReading
  lastFedAt?: string | null
}

export interface HardwareAdapter {
  mode: 'demo' | 'esp32_local_wifi'
  isConnected: boolean
  endpointUrl: string
  fetchLatestPacket: () => Promise<HardwarePacket | null>
}

const SIMULATED_SEQUENCE: Omit<LiveHardwareReading, 'timestamp' | 'source'>[] = [
  {
    slurryTempC: 30.8,
    previousSlurryTempC: 30.7,
    tempTrend: 'flat',
    gasPressure: 'OK',
    pressureKpa: 1.48,
    taredBaselineKpa: 1.5,
    lastFedAt: '07:45',
  },
  {
    slurryTempC: 26.4,
    previousSlurryTempC: 28.2,
    tempTrend: 'down',
    gasPressure: 'OK',
    pressureKpa: 1.41,
    taredBaselineKpa: 1.5,
    lastFedAt: '07:45',
  },
  {
    slurryTempC: 29.1,
    previousSlurryTempC: 29.0,
    tempTrend: 'flat',
    gasPressure: 'LOW',
    pressureKpa: 1.04,
    taredBaselineKpa: 1.5,
    lastFedAt: '07:45',
  },
  {
    slurryTempC: 21.3,
    previousSlurryTempC: 23.1,
    tempTrend: 'down',
    gasPressure: 'LOW',
    pressureKpa: 0.96,
    taredBaselineKpa: 1.5,
    lastFedAt: '07:45',
  },
  {
    slurryTempC: 24.8,
    previousSlurryTempC: 23.5,
    tempTrend: 'up',
    gasPressure: 'OK',
    pressureKpa: 1.44,
    taredBaselineKpa: 1.5,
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

/**
 * Modular hardware adapter for local Wi-Fi ESP32 telemetry.
 * Attempts to read from the local ESP32 endpoint with a short timeout and
 * falls back cleanly to a deterministic simulator when hardware is disconnected.
 */
export const esp32LocalWifiAdapter: HardwareAdapter = {
  mode: 'esp32_local_wifi',
  isConnected: false,
  endpointUrl: 'http://bioguard.local/api/v1/readings',
  async fetchLatestPacket(): Promise<HardwarePacket | null> {
    if (typeof fetch === 'undefined') return null
    const controller = new AbortController()
    const timeoutId = globalThis.setTimeout(() => controller.abort(), 1200)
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

export async function readLiveHardwareReading(
  stepIndex: number,
): Promise<LiveHardwareReading> {
  const packet = await esp32LocalWifiAdapter.fetchLatestPacket()
  const nowStamp = formatHHMM()

  if (packet && packet.connected) {
    const core =
      packet.probes.find((p) => p.id === 'slurry_core') ?? packet.probes[0]
    const delta = core.valueC - core.previousWindowC
    const tempTrend = delta >= 0.3 ? 'up' : delta <= -0.3 ? 'down' : 'flat'
    const pressureDrop =
      packet.pressure.taredBaselineKpa - packet.pressure.currentKpa

    return {
      slurryTempC: core.valueC,
      previousSlurryTempC: core.previousWindowC,
      tempTrend,
      gasPressure: pressureDrop >= 0.3 ? 'LOW' : 'OK',
      pressureKpa: packet.pressure.currentKpa,
      taredBaselineKpa: packet.pressure.taredBaselineKpa,
      lastFedAt: packet.lastFedAt ?? null,
      timestamp: core.timestamp || nowStamp,
      source: 'hardware',
    }
  }

  const sim = SIMULATED_SEQUENCE[stepIndex % SIMULATED_SEQUENCE.length]
  return {
    ...sim,
    timestamp: nowStamp,
    source: 'simulator',
  }
}
