import type { PressureReading, TemperatureProbe } from '../types/bioguard'

export interface HardwarePacket {
  deviceId: string
  firmwareVersion: string
  connected: boolean
  endpointLabel: string
  probes: TemperatureProbe[]
  pressure: PressureReading
}

export interface HardwareAdapter {
  mode: 'demo' | 'esp32_local_wifi'
  isConnected: boolean
  endpointUrl: string
  fetchLatestPacket: () => Promise<HardwarePacket | null>
}

/**
 * Modular hardware adapter for local Wi-Fi ESP32 telemetry.
 * The dashboard never pretends live sensor hardware is connected when running in Demo Mode.
 */
export const esp32LocalWifiAdapter: HardwareAdapter = {
  mode: 'esp32_local_wifi',
  isConnected: false,
  endpointUrl: 'http://bioguard.local/api/v1/readings',
  async fetchLatestPacket(): Promise<HardwarePacket | null> {
    // Hardware polling is intentionally disabled until connected to a live ESP32 local access point.
    return null
  },
}
