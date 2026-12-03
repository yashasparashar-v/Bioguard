export type Language = 'en' | 'kn'

export type TechnicianState =
  | 'Healthy'
  | 'Watch'
  | 'Investigate'
  | 'Recovery'
  | 'Recovery Verified'

export type FarmerStatus = 'GREEN' | 'YELLOW' | 'RED'

export type DemoScenarioId =
  | 'healthy'
  | 'watch'
  | 'investigate'
  | 'recovery'
  | 'recovery_verified'

export type FeedStatus = 'Normal' | 'Half' | 'Paused'
export type FlameStatus = 'Good' | 'Weak'
export type TempTrend = 'up' | 'down' | 'flat'
export type GasPressureState = 'OK' | 'LOW'

export interface LiveHardwareReading {
  slurryTempC: number
  previousSlurryTempC: number
  tempTrend: TempTrend
  gasPressure: GasPressureState
  pressureKpa: number
  taredBaselineKpa: number
  gasTankLevelPct?: number
  lastFedAt: string | null
  timestamp: string
  source: 'hardware' | 'simulator'
}

export interface TemperatureProbe {
  id: 'slurry_core' | 'slurry_upper' | 'ambient_air' | 'inlet_water'
  labelEn: string
  labelKn: string
  valueC: number
  previousWindowC: number
  timestamp: string
}

export interface PressureReading {
  currentKpa: number
  taredBaselineKpa: number
  previousWindowDeltaKpa: number
  timestamp: string
}

export interface PhCheck {
  value: number
  recordedAt: string
  daysAgo: number
  note?: string
  isDemoSample: boolean
}

export interface StoveSession {
  active: boolean
  startedAt: number | null
  expiresAt: number | null
}

export interface RuleThresholds {
  tempDropThresholdC: number // Default 1.0 °C over window
  lowTempThresholdC: number // Default 28.0 °C
  pressureDropThresholdKpa: number // Default 0.3 kPa from tared baseline
  phMin: number // Default 6.8
  phMax: number // Default 7.4
  flameWeakWindowHours: number // Default 24h
  windowMinutesReal: number // Default 60 min
  windowMinutesDemo: number // Default 2 min
}

export type SignalCode =
  | 'temp_falling'
  | 'low_temp'
  | 'pressure_falling'
  | 'ph_out_of_band'
  | 'flame_weak'

export interface FiredSignal {
  code: SignalCode
  labelEn: string
  labelKn: string
  detailEn: string
  detailKn: string
  severity: 'warning' | 'critical'
}

export interface EventLogItem {
  id: string
  timestamp: string
  type:
    | 'feeding_recorded'
    | 'stove_recorded'
    | 'temp_falling'
    | 'pressure_declining'
    | 'state_changed'
    | 'ph_requested'
    | 'ph_entered'
    | 'recovery_started'
    | 'temp_recovering'
    | 'recovery_verified'
  titleEn: string
  titleKn: string
  detailEn: string
  detailKn: string
  source: 'demo' | 'user' | 'engine'
}

export interface TemperaturePoint {
  timeLabel: string
  slurryC: number
  outsideC: number
}

export interface ScenarioData {
  id: DemoScenarioId
  nameEn: string
  nameKn: string
  summaryEn: string
  summaryKn: string
  probes: TemperatureProbe[]
  pressure: PressureReading
  gasTankLevelPct: number
  phCheck: PhCheck
  feedStatus: FeedStatus
  flameStatus: FlameStatus
  flameWeakHoursAgo: number | null
  stoveSessionActive: boolean
  consecutiveStressWindows: number
  hadPriorRecovery: boolean
  postRecoveryHealthyWindows: number
  temperatureSeries: TemperaturePoint[]
  events: EventLogItem[]
  audioAssetPath: string
}

export interface RuleEngineEvaluation {
  technicianState: TechnicianState
  farmerStatus: FarmerStatus
  firedSignals: FiredSignal[]
  pressureSuppressed: boolean
  gasAvailability: 'GOOD' | 'LOW' | 'STOVE_USE'
  actionEn: string
  actionKn: string
  whyEn: string
  whyKn: string
  statusHeadlineEn: string
  statusHeadlineKn: string
  statusSubtextEn: string
  statusSubtextKn: string
  audioAssetPath: string
}
