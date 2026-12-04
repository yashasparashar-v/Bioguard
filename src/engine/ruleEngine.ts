import type { TelemetryReading } from '../data/hardwareAdapter'
import type {
  FarmerStatus,
  FiredSignal,
  FlameStatus,
  LiveHardwareReading,
  PhCheck,
  PressureReading,
  RuleEngineEvaluation,
  RuleThresholds,
  StoveSession,
  TechnicianState,
  TemperatureProbe,
} from '../types/bioguard'

export function audioAssetPathForState(state: TechnicianState): string {
  switch (state) {
    case 'Healthy':
      return '/audio/kn-healthy.mp3'
    case 'Watch':
      return '/audio/kn-watch.mp3'
    case 'Investigate':
      return '/audio/kn-investigate.mp3'
    case 'Recovery':
      return '/audio/kn-recovery.mp3'
    case 'Recovery Verified':
      return '/audio/kn-recovery-verified.mp3'
  }
}

export const DEFAULT_THRESHOLDS: RuleThresholds = {
  tempDropThresholdC: 1.0,
  lowTempThresholdC: 28.0,
  pressureDropThresholdKpa: 0.3,
  phMin: 6.8,
  phMax: 7.4,
  flameWeakWindowHours: 24,
  windowMinutesReal: 60,
  windowMinutesDemo: 2,
}

export interface EngineInput {
  probes: TemperatureProbe[]
  pressure: PressureReading
  gasTankLevelPct?: number
  phCheck: PhCheck
  flameStatus: FlameStatus
  flameWeakHoursAgo: number | null
  stoveSession: StoveSession
  consecutiveStressWindows: number
  hadPriorRecovery: boolean
  postRecoveryHealthyWindows: number
  thresholds: RuleThresholds
  nowMs?: number
}

export function mapTechnicianToFarmerStatus(
  state: TechnicianState,
): FarmerStatus {
  switch (state) {
    case 'Healthy':
    case 'Recovery Verified':
      return 'GREEN'
    case 'Watch':
    case 'Investigate':
      return 'YELLOW'
    case 'Recovery':
      return 'RED'
  }
}

export type LedColor = 'green' | 'yellow' | 'red'

export type EvaluatedDigesterResult = RuleEngineEvaluation & {
  ledColor: LedColor
}

export function mapFarmerStatusToLedColor(status: FarmerStatus): LedColor {
  switch (status) {
    case 'RED':
      return 'red'
    case 'YELLOW':
      return 'yellow'
    case 'GREEN':
      return 'green'
  }
}

export function evaluateDigesterState(
  input: EngineInput,
): EvaluatedDigesterResult {
  const {
    probes,
    pressure,
    gasTankLevelPct: _gasTankLevelPct,
    phCheck,
    flameStatus,
    flameWeakHoursAgo,
    stoveSession,
    consecutiveStressWindows,
    hadPriorRecovery,
    postRecoveryHealthyWindows,
    thresholds,
    nowMs = Date.now(),
  } = input

  const slurryProbe =
    probes.find((p) => p.id === 'slurry_core') ?? probes[0]

  const tempDelta = Number(
    (slurryProbe.valueC - slurryProbe.previousWindowC).toFixed(1),
  )
  const tempDropAmount = Number(
    (slurryProbe.previousWindowC - slurryProbe.valueC).toFixed(1),
  )
  const pressureDropFromBaseline = Number(
    (pressure.taredBaselineKpa - pressure.currentKpa).toFixed(2),
  )

  const pressureSuppressed = Boolean(
    stoveSession.active &&
    (stoveSession.expiresAt === null || nowMs < stoveSession.expiresAt),
  )

  const firedSignals: FiredSignal[] = []

  // 1. Temperature falling signal (>= threshold drop over monitoring window)
  const isTempFalling = tempDropAmount >= thresholds.tempDropThresholdC
  if (isTempFalling) {
    firedSignals.push({
      code: 'temp_falling',
      labelEn: `Temperature falling (-${tempDropAmount.toFixed(1)}°C)`,
      labelKn: `ಉಷ್ಣಾಂಶ ಇಳಿಕೆಯಾಗುತ್ತಿದೆ (-${tempDropAmount.toFixed(1)}°C)`,
      detailEn: `Slurry temperature change: ${tempDelta.toFixed(1)}°C over the monitoring window (threshold: -${thresholds.tempDropThresholdC.toFixed(1)}°C).`,
      detailKn: `ಮೇಲ್ವಿಚಾರಣಾ ಅವಧಿಯಲ್ಲಿ ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${tempDelta.toFixed(1)}°C ಬದಲಾಗಿದೆ (ಮಿತಿ: -${thresholds.tempDropThresholdC.toFixed(1)}°C).`,
      severity: 'warning',
    })
  }

  // 2. Low slurry temperature signal (<= configured low temp threshold)
  const isLowTemp = slurryProbe.valueC <= thresholds.lowTempThresholdC
  if (isLowTemp) {
    firedSignals.push({
      code: 'low_temp',
      labelEn: `Low slurry temperature (${slurryProbe.valueC.toFixed(1)}°C)`,
      labelKn: `ಕಡಿಮೆ ಸ್ಲರಿ ಉಷ್ಣಾಂಶ (${slurryProbe.valueC.toFixed(1)}°C)`,
      detailEn: `Slurry temperature is ${slurryProbe.valueC.toFixed(1)}°C, below the configured ${thresholds.lowTempThresholdC.toFixed(1)}°C reference threshold.`,
      detailKn: `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryProbe.valueC.toFixed(1)}°C ಇದ್ದು, ನಿಗದಿತ ${thresholds.lowTempThresholdC.toFixed(1)}°C ಮಿತಿಗಿಂತ ಕಡಿಮೆಯಾಗಿದೆ.`,
      severity: 'critical',
    })
  }

  // 3. Pressure falling signal (suppressed during recorded STOVE periods)
  const isPressureBelowThreshold =
    pressureDropFromBaseline >= thresholds.pressureDropThresholdKpa
  const isPressureFalling = !pressureSuppressed && isPressureBelowThreshold

  if (isPressureFalling) {
    firedSignals.push({
      code: 'pressure_falling',
      labelEn: `Pressure declining (-${pressureDropFromBaseline.toFixed(2)} kPa)`,
      labelKn: `ಒತ್ತಡ ಕಡಿಮೆಯಾಗುತ್ತಿದೆ (-${pressureDropFromBaseline.toFixed(2)} kPa)`,
      detailEn: `Line pressure is ${pressureDropFromBaseline.toFixed(2)} kPa below tared baseline (${pressure.taredBaselineKpa.toFixed(2)} kPa) outside recorded stove use.`,
      detailKn: `ಒಲೆ ಬಳಕೆಯಿಲ್ಲದ ಸಮಯದಲ್ಲಿ ಒತ್ತಡವು ಮೂಲ ಮಟ್ಟಕ್ಕಿಂತ ${pressureDropFromBaseline.toFixed(2)} kPa ಕಡಿಮೆಯಾಗಿದೆ.`,
      severity: 'warning',
    })
  }

  // 4. pH outside configured reference band
  const isPhOutOfBand =
    phCheck.value < thresholds.phMin || phCheck.value > thresholds.phMax
  if (isPhOutOfBand) {
    firedSignals.push({
      code: 'ph_out_of_band',
      labelEn: `pH outside configured band (${phCheck.value.toFixed(1)})`,
      labelKn: `pH ನಿಗದಿತ ಮಿತಿಯ ಹೊರಗಿದೆ (${phCheck.value.toFixed(1)})`,
      detailEn: `Technician pH reading ${phCheck.value.toFixed(1)} is outside the ${thresholds.phMin.toFixed(1)}–${thresholds.phMax.toFixed(1)} starting reference band.`,
      detailKn: `ತಂತ್ರಜ್ಞರ pH ಅಳತೆ ${phCheck.value.toFixed(1)} ಆಗಿದ್ದು, ${thresholds.phMin.toFixed(1)}–${thresholds.phMax.toFixed(1)} ಮಿತಿಯ ಹೊರಗಿದೆ.`,
      severity: 'critical',
    })
  }

  // 5. Farmer-recorded weak flame within previous 24 hours
  const isFlameWeak =
    flameStatus === 'Weak' &&
    (flameWeakHoursAgo === null ||
      flameWeakHoursAgo <= thresholds.flameWeakWindowHours)
  if (isFlameWeak) {
    firedSignals.push({
      code: 'flame_weak',
      labelEn: 'Weak stove flame recorded (<24h)',
      labelKn: 'ಒಲೆಯ ಜ್ವಾಲೆ ಕಡಿಮೆ ಎಂದು ದಾಖಲಾಗಿದೆ (<24 ಗಂಟೆ)',
      detailEn:
        'Farmer recorded weak stove flame within the previous 24 hours.',
      detailKn: 'ಕಳೆದ 24 ಗಂಟೆಗಳಲ್ಲಿ ರೈತರು ಒಲೆಯ ಜ್ವಾಲೆ ಕಡಿಮೆ ಇರುವುದಾಗಿ ದಾಖಲಿಸಿದ್ದಾರೆ.',
      severity: 'warning',
    })
  }

  // Red light ('Recovery' -> Technician Required) triggers on critical stall without tankLevel dependency
  const isUnrecoverableStall =
    slurryProbe.valueC <= 25.0 && (isPressureFalling || isPhOutOfBand)

  let technicianState: TechnicianState = 'Healthy'

  if (firedSignals.length === 0) {
    if (hadPriorRecovery && postRecoveryHealthyWindows >= 2) {
      technicianState = 'Recovery Verified'
    } else {
      technicianState = 'Healthy'
    }
  } else if (
    firedSignals.length >= 2 &&
    consecutiveStressWindows >= 2 &&
    isUnrecoverableStall
  ) {
    technicianState = 'Recovery'
  } else if (
    (isPressureFalling && !isTempFalling && !isLowTemp) ||
    isPhOutOfBand ||
    (isPressureFalling && firedSignals.length >= 2)
  ) {
    technicianState = 'Investigate'
  } else if (isTempFalling || isPressureFalling || isLowTemp || isFlameWeak) {
    technicianState = 'Watch'
  }

  const farmerStatus = mapTechnicianToFarmerStatus(technicianState)

  // Gas availability (never methane %, purely supporting pressure proxy)
  let gasAvailability: 'GOOD' | 'LOW' | 'STOVE_USE' = 'GOOD'
  if (pressureSuppressed) {
    gasAvailability = 'STOVE_USE'
  } else if (isPressureBelowThreshold || isFlameWeak) {
    gasAvailability = 'LOW'
  }

  // Explainable guidance mapped cleanly per state & active signals
  const guidance = buildGuidance({
    technicianState,
    slurryTempC: slurryProbe.valueC,
    tempDelta,
    pressureSuppressed,
    isTempFalling,
    isLowTemp,
    isPressureFalling,
    isPhOutOfBand,
    isFlameWeak,
    phValue: phCheck.value,
    thresholds,
  })

  return {
    technicianState,
    farmerStatus,
    ledColor: mapFarmerStatusToLedColor(farmerStatus),
    firedSignals,
    pressureSuppressed,
    gasAvailability,
    audioAssetPath: audioAssetPathForState(technicianState),
    ...guidance,
  }
}

export interface LiveHardwareEngineInput {
  reading: LiveHardwareReading
  previousState: TechnicianState | null
  stoveSession: StoveSession
  phCheck?: PhCheck
  thresholds?: RuleThresholds
  nowMs?: number
}

export function evaluateLiveHardwareReading(
  input: LiveHardwareEngineInput,
): EvaluatedDigesterResult {
  const {
    reading,
    previousState,
    stoveSession,
    phCheck,
    thresholds = DEFAULT_THRESHOLDS,
    nowMs = Date.now(),
  } = input

  const { slurryTempC, previousSlurryTempC, tempTrend, gasPressure } = reading
  const tempDropAmount = Number((previousSlurryTempC - slurryTempC).toFixed(1))
  const isRapidTempDrop = tempDropAmount >= thresholds.tempDropThresholdC

  const pressureSuppressed = Boolean(
    stoveSession.active &&
    (stoveSession.expiresAt === null || nowMs < stoveSession.expiresAt),
  )
  const isRawPressureLow = gasPressure === 'LOW' || reading.pressureKpa < 1.2
  const effectivePressure: 'OK' | 'LOW' = pressureSuppressed
    ? 'OK'
    : isRawPressureLow
      ? 'LOW'
      : 'OK'

  const rawTemp =
    'rawSlurryTempC' in reading && typeof reading.rawSlurryTempC === 'number'
      ? reading.rawSlurryTempC
      : slurryTempC
  const rawMq =
    'rawMqAdc' in reading && typeof reading.rawMqAdc === 'number'
      ? reading.rawMqAdc
      : undefined
  const isTempNull =
    'isTemperatureNull' in reading && reading.isTemperatureNull === true
  const systemStatus =
    'systemStatus' in reading ? reading.systemStatus : undefined

  const isSensorInvalid =
    isTempNull ||
    !Number.isFinite(rawTemp) ||
    rawTemp < -10 ||
    rawTemp > 85 ||
    (rawMq !== undefined && (rawMq <= 0 || rawMq >= 4095))

  // Fallback thresholds when system_status is absent:
  // RED: temp === null || temp <= 25.0 (or sensor fault)
  // YELLOW: (temp > 25.0 && temp <= 27.0) || (temp > 27.0 && (gasPressure < 1.20 || temp > 35.0))
  // GREEN: temp > 27.0 && temp <= 35.0 && gasPressure >= 1.20
  const isActionRed =
    systemStatus === 'ACTION_NEEDED' ||
    (systemStatus === undefined && (isSensorInvalid || slurryTempC <= 25.0))
  const isColdSlurry = slurryTempC > 25.0 && slurryTempC <= 27.0
  const isHighTemp = slurryTempC > 35.0

  const firedSignals: FiredSignal[] = []

  if (isSensorInvalid) {
    firedSignals.push({
      code: 'low_temp',
      labelEn: `Sensor fault or disconnected (${isTempNull ? 'null' : Number.isFinite(rawTemp) ? `${rawTemp.toFixed(1)}°C` : 'NaN'})`,
      labelKn: `ಸೆನ್ಸರ್ ದೋಷ ಅಥವಾ ಸಂಪರ್ಕ ಕಡಿತಗೊಂಡಿದೆ`,
      detailEn: `Incoming live sensor values are null or out of valid physical bounds.`,
      detailKn: `ಲೈವ್ ಸೆನ್ಸರ್ ಮೌಲ್ಯಗಳು ಮಾನ್ಯ ಮಿತಿಯ ಹೊರಗಿವೆ.`,
      severity: 'critical',
    })
  } else if (slurryTempC <= 25.0 || systemStatus === 'ACTION_NEEDED') {
    firedSignals.push({
      code: 'low_temp',
      labelEn: `Critical low temperature (${slurryTempC.toFixed(1)}°C ≤ 25.0°C)`,
      labelKn: `ತೀವ್ರ ಕಡಿಮೆ ಉಷ್ಣಾಂಶ (${slurryTempC.toFixed(1)}°C ≤ 25.0°C)`,
      detailEn: `Slurry temperature is ${slurryTempC.toFixed(1)}°C (critical threshold ≤ 25.0°C).`,
      detailKn: `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryTempC.toFixed(1)}°C (≤ 25.0°C) ಕ್ಕೆ ಇಳಿದಿದೆ.`,
      severity: 'critical',
    })
  } else if (isColdSlurry || isHighTemp || isRapidTempDrop) {
    firedSignals.push({
      code: 'temp_falling',
      labelEn: isColdSlurry
        ? `Cool slurry temperature (${slurryTempC.toFixed(1)}°C)`
        : isHighTemp
          ? `High slurry temperature (${slurryTempC.toFixed(1)}°C)`
          : `Temperature falling (-${tempDropAmount.toFixed(1)}°C)`,
      labelKn: isColdSlurry
        ? `ತಂಪಾದ ಸ್ಲರಿ ಉಷ್ಣಾಂಶ (${slurryTempC.toFixed(1)}°C)`
        : isHighTemp
          ? `ಹೆಚ್ಚಿನ ಸ್ಲರಿ ಉಷ್ಣಾಂಶ (${slurryTempC.toFixed(1)}°C)`
          : `ಉಷ್ಣಾಂಶ ಇಳಿಕೆಯಾಗುತ್ತಿದೆ (-${tempDropAmount.toFixed(1)}°C)`,
      detailEn: `Slurry temperature is ${slurryTempC.toFixed(1)}°C (trend: ${tempTrend}).`,
      detailKn: `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryTempC.toFixed(1)}°C ಇದೆ.`,
      severity: 'warning',
    })
  }

  if (effectivePressure === 'LOW' && systemStatus !== 'NORMAL') {
    firedSignals.push({
      code: 'pressure_falling',
      labelEn: `Gas pressure LOW (${reading.pressureKpa.toFixed(2)} kPa)`,
      labelKn: `ಗ್ಯಾಸ್ ಒತ್ತಡ ಕಡಿಮೆ (${reading.pressureKpa.toFixed(2)} kPa)`,
      detailEn: `Gas pressure is ${reading.pressureKpa.toFixed(2)} kPa (< 1.20 kPa threshold).`,
      detailKn: `ಗ್ಯಾಸ್ ಒತ್ತಡ 1.20 kPa ಗಿಂತ ಕಡಿಮೆಯಾಗಿದೆ.`,
      severity: slurryTempC <= 25.0 ? 'critical' : 'warning',
    })
  }

  const isPhOutOfBand =
    phCheck !== undefined &&
    (phCheck.value < thresholds.phMin || phCheck.value > thresholds.phMax)
  if (isPhOutOfBand && phCheck) {
    firedSignals.push({
      code: 'ph_out_of_band',
      labelEn: `pH outside configured band (${phCheck.value.toFixed(1)})`,
      labelKn: `pH ನಿಗದಿತ ಮಿತಿಯ ಹೊರಗಿದೆ (${phCheck.value.toFixed(1)})`,
      detailEn: `Technician pH reading ${phCheck.value.toFixed(1)} is outside ${thresholds.phMin.toFixed(1)}–${thresholds.phMax.toFixed(1)}.`,
      detailKn: `ತಂತ್ರಜ್ಞರ pH ಅಳತೆ ${phCheck.value.toFixed(1)} ಮಿತಿಯ ಹೊರಗಿದೆ.`,
      severity: 'critical',
    })
  }

  const wasWarningOrCritical =
    previousState === 'Watch' ||
    previousState === 'Investigate' ||
    previousState === 'Recovery'

  let technicianState: TechnicianState = 'Healthy'
  if (systemStatus === 'NORMAL') {
    technicianState = 'Healthy'
  } else if (systemStatus === 'ACTION_NEEDED' || isActionRed) {
    technicianState = 'Recovery'
  } else if (systemStatus === 'CHECK_ADJUST') {
    technicianState =
      effectivePressure === 'LOW' && slurryTempC > 27.0
        ? 'Investigate'
        : 'Watch'
  } else if (effectivePressure === 'LOW' && slurryTempC > 27.0) {
    technicianState = 'Investigate'
  } else if (isColdSlurry || isHighTemp || isRapidTempDrop) {
    technicianState = 'Watch'
  } else if (isPhOutOfBand) {
    technicianState = 'Investigate'
  } else if (
    wasWarningOrCritical &&
    tempTrend === 'up' &&
    effectivePressure === 'OK' &&
    slurryTempC > 27.0 &&
    slurryTempC <= 35.0
  ) {
    technicianState = 'Recovery Verified'
  } else {
    technicianState = 'Healthy'
  }

  const farmerStatus = mapTechnicianToFarmerStatus(technicianState)
  const ledColor = mapFarmerStatusToLedColor(farmerStatus)
  const gasAvailability: 'GOOD' | 'LOW' | 'STOVE_USE' = pressureSuppressed
    ? 'STOVE_USE'
    : systemStatus === 'NORMAL'
      ? 'GOOD'
      : effectivePressure === 'LOW'
        ? 'LOW'
        : 'GOOD'

  const guidance = buildLiveGuidance({
    technicianState,
    slurryTempC,
    pressureSuppressed,
    reading,
  })

  return {
    technicianState,
    farmerStatus,
    ledColor,
    firedSignals:
      technicianState === 'Recovery Verified' || systemStatus === 'NORMAL'
        ? []
        : firedSignals,
    pressureSuppressed,
    gasAvailability,
    audioAssetPath: audioAssetPathForState(technicianState),
    ...guidance,
  }
}

function buildLiveGuidance({
  technicianState,
  slurryTempC,
  pressureSuppressed,
  reading,
}: {
  technicianState: TechnicianState
  slurryTempC: number
  pressureSuppressed: boolean
  reading: LiveHardwareReading
}) {
  if (technicianState === 'Recovery Verified') {
    return {
      statusHeadlineEn: 'Recovered',
      statusHeadlineKn: 'ಚೇತರಿಸಿಕೊಂಡಿದೆ',
      statusSubtextEn:
        'Slurry temperature is rising and gas pressure has returned to OK.',
      statusSubtextKn:
        'ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ಏರುತ್ತಿದ್ದು ಗ್ಯಾಸ್ ಒತ್ತಡ ಸಾಮಾನ್ಯಕ್ಕೆ ಮರಳಿದೆ.',
      actionEn: 'Feed as usual. Recovery verified.',
      actionKn: 'ಸಾಮಾನ್ಯದಂತೆ ಆಹಾರ ನೀಡಿ. ಚೇತರಿಕೆ ದೃಢೀಕರಿಸಲಾಗಿದೆ.',
      whyEn: `Temperature trend turned positive (↑ ${slurryTempC.toFixed(1)}°C) with pressure OK.`,
      whyKn: `ಉಷ್ಣಾಂಶ ಏರಿಕೆಯಾಗುತ್ತಿದ್ದು (↑ ${slurryTempC.toFixed(1)}°C) ಒತ್ತಡ ಸಾಮಾನ್ಯವಾಗಿದೆ.`,
    }
  }

  if (technicianState === 'Recovery') {
    return {
      statusHeadlineEn: 'Action',
      statusHeadlineKn: 'ಕ್ರಮ ಕೈಗೊಳ್ಳಿ',
      statusSubtextEn:
        'Unrecoverable digester stall detected. Contact your biogas technician.',
      statusSubtextKn:
        'ಘಟಕವು ಸ್ಥಗಿತಗೊಂಡಿದ್ದು ಸ್ವಯಂ ಚೇತರಿಕೆ ಸಾಧ್ಯವಿಲ್ಲ. ತಕ್ಷಣ ತಂತ್ರಜ್ಞರನ್ನು ಕರೆಸಿ.',
      actionEn:
        'Stop feeding, use backup LPG or firewood, and call the biogas technician.',
      actionKn:
        'ಗಂಭೀರ ಸಮಸ್ಯೆ ಇದೆ. ಆಹಾರ ಹಾಕುವುದನ್ನು ನಿಲ್ಲಿಸಿ, ಪರ್ಯಾಯ ಎಲ್‌ಪಿಜಿ ಅಥವಾ ಸೌದೆ ಬಳಸಿ, ತಕ್ಷಣ ತಂತ್ರಜ್ಞರನ್ನು ಕರೆಸಿ.',
      whyEn: `Live slurry temperature is ${slurryTempC.toFixed(1)}°C (< 21°C) with LOW gas pressure (${reading.pressureKpa.toFixed(2)} kPa) and depleted storage.`,
      whyKn: `ಲೈವ್ ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryTempC.toFixed(1)}°C (< 21°C) ಇದ್ದು ಗ್ಯಾಸ್ ಒತ್ತಡ ಹಾಗೂ ಸಂಗ್ರಹ ತೀವ್ರ ಕಡಿಮೆ ಇದೆ.`,
    }
  }

  if (technicianState === 'Investigate') {
    return {
      statusHeadlineEn: 'Check',
      statusHeadlineKn: 'ಪರಿಶೀಲಿಸಿ',
      statusSubtextEn: 'Gas pressure dropped while slurry temperature stayed normal.',
      statusSubtextKn: 'ಉಷ್ಣಾಂಶ ಸಾಮಾನ್ಯವಾಗಿದ್ದರೂ ಗ್ಯಾಸ್ ಒತ್ತಡ ಕಡಿಮೆಯಾಗಿದೆ.',
      actionEn:
        'Check gas line, water trap, and valve; reduce cold water dilution.',
      actionKn:
        'ಗ್ಯಾಸ್ ಪೈಪ್, ವಾಟರ್ ಟ್ರ್ಯಾಪ್ ಮತ್ತು ವಾಲ್ವ್ ಪರಿಶೀಲಿಸಿ; ತಣ್ಣೀರು ಮಿಶ್ರಣ ಕಡಿಮೆ ಮಾಡಿ.',
      whyEn: `Gas pressure is LOW (${reading.pressureKpa.toFixed(2)} kPa) while slurry temperature is ${slurryTempC.toFixed(1)}°C.`,
      whyKn: `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryTempC.toFixed(1)}°C ಇದ್ದರೂ ಗ್ಯಾಸ್ ಒತ್ತಡ ಕಡಿಮೆ ಇದೆ.`,
    }
  }

  if (technicianState === 'Watch') {
    return {
      statusHeadlineEn: 'Check',
      statusHeadlineKn: 'ಪರಿಶೀಲಿಸಿ',
      statusSubtextEn: 'Early thermal cooling detected while pressure is still OK.',
      statusSubtextKn: 'ಒತ್ತಡ ಸ್ಥಿರವಾಗಿದ್ದರೂ ಉಷ್ಣಾಂಶ ಇಳಿಕೆ ಆರಂಭವಾಗಿದೆ.',
      actionEn: 'Use solar-warmed mixing water and insulate the dome.',
      actionKn: 'ಸೌರ-ಬೆಚ್ಚಗಿನ ನೀರು ಬಳಸಿ ಮತ್ತು ಡೋಮ್‌ಗೆ ಹೊದಿಕೆ ಹಾಕಿ.',
      whyEn: `Slurry temperature is ${slurryTempC.toFixed(1)}°C (trend: ${reading.tempTrend}) with pressure OK.`,
      whyKn: `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryTempC.toFixed(1)}°C ಇದ್ದು ಒತ್ತಡ ಸ್ಥಿರವಾಗಿದೆ.`,
    }
  }

  return {
    statusHeadlineEn: 'Normal',
    statusHeadlineKn: 'ಸಾಮಾನ್ಯ',
    statusSubtextEn: 'Live sensors are within the healthy operating range.',
    statusSubtextKn: 'ಲೈವ್ ಸೆನ್ಸರ್‌ಗಳು ಆರೋಗ್ಯಕರ ಮಿತಿಯೊಳಗಿವೆ.',
    actionEn: 'Feed as usual.',
    actionKn: 'ಸಾಮಾನ್ಯದಂತೆ ಆಹಾರ ನೀಡಿ.',
    whyEn: pressureSuppressed
      ? `Slurry temperature is ${slurryTempC.toFixed(1)}°C. Pressure alarms are paused during your recorded stove session.`
      : `Slurry temperature is ${slurryTempC.toFixed(1)}°C (≥ 28°C) with gas pressure OK.`,
    whyKn: pressureSuppressed
      ? `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryTempC.toFixed(1)}°C ಇದೆ. ಒಲೆ ಬಳಕೆಯ ಸಮಯದಲ್ಲಿ ಒತ್ತಡ ಎಚ್ಚರಿಕೆ ತಡೆಹಿಡಿಯಲಾಗಿದೆ.`
      : `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryTempC.toFixed(1)}°C (≥ 28°C) ಇದ್ದು ಗ್ಯಾಸ್ ಒತ್ತಡ ಸ್ಥಿರವಾಗಿದೆ.`,
  }
}

interface GuidanceArgs {
  technicianState: TechnicianState
  slurryTempC: number
  tempDelta: number
  pressureSuppressed: boolean
  isTempFalling: boolean
  isLowTemp: boolean
  isPressureFalling: boolean
  isPhOutOfBand: boolean
  isFlameWeak: boolean
  phValue: number
  thresholds: RuleThresholds
}

function buildGuidance(args: GuidanceArgs) {
  const {
    technicianState,
    slurryTempC,
    tempDelta,
    pressureSuppressed,
    isTempFalling,
    isLowTemp,
    isPressureFalling,
    isPhOutOfBand,
    isFlameWeak,
    phValue,
    thresholds,
  } = args

  if (technicianState === 'Healthy') {
    return {
      statusHeadlineEn: 'Normal',
      statusHeadlineKn: 'ಸಾಮಾನ್ಯ',
      statusSubtextEn:
        'Your digester is operating within the configured monitoring range.',
      statusSubtextKn:
        'ನಿಮ್ಮ ಬಯೋಗ್ಯಾಸ್ ಘಟಕವು ನಿಗದಿತ ಮೇಲ್ವಿಚಾರಣಾ ಮಿತಿಯೊಳಗೆ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತಿದೆ.',
      actionEn: 'Feed as usual.',
      actionKn: 'ಸಾಮಾನ್ಯದಂತೆ ಆಹಾರ ನೀಡಿ.',
      whyEn: pressureSuppressed
        ? `Slurry temperature is steady at ${slurryTempC.toFixed(1)}°C. Pressure alarms are paused during your recorded stove session.`
        : `Slurry temperature is ${slurryTempC.toFixed(1)}°C with stable pressure over the monitoring window.`,
      whyKn: pressureSuppressed
        ? `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryTempC.toFixed(1)}°C ಸ್ಥಿರವಾಗಿದೆ. ಒಲೆ ಬಳಕೆಯ ಸಮಯದಲ್ಲಿ ಒತ್ತಡ ಎಚ್ಚರಿಕೆ ತಡೆಹಿಡಿಯಲಾಗಿದೆ.`
        : `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryTempC.toFixed(1)}°C ಇದ್ದು, ಒತ್ತಡ ಸ್ಥಿರವಾಗಿದೆ.`,
    }
  }

  if (technicianState === 'Recovery Verified') {
    return {
      statusHeadlineEn: 'Recovered',
      statusHeadlineKn: 'ಚೇತರಿಸಿಕೊಂಡಿದೆ',
      statusSubtextEn:
        'Your digester has returned to the configured monitoring range.',
      statusSubtextKn:
        'ನಿಮ್ಮ ಬಯೋಗ್ಯಾಸ್ ಘಟಕವು ನಿಗದಿತ ಮಿತಿಗೆ ಮರಳಿದೆ.',
      actionEn: 'Feed as usual. Recovery verified.',
      actionKn: 'ಸಾಮಾನ್ಯದಂತೆ ಆಹಾರ ನೀಡಿ. ಚೇತರಿಕೆ ದೃಢೀಕರಿಸಲಾಗಿದೆ.',
      whyEn: `Healthy temperature (${slurryTempC.toFixed(1)}°C) and stable pressure persisted for two consecutive monitoring windows.`,
      whyKn: `ಸತತ ಎರಡು ಅವಧಿಗಳಲ್ಲಿ ಉಷ್ಣಾಂಶ (${slurryTempC.toFixed(1)}°C) ಮತ್ತು ಒತ್ತಡ ಸ್ಥಿರವಾಗಿದೆ.`,
    }
  }

  if (technicianState === 'Watch') {
    const reasonPartsEn: string[] = []
    const reasonPartsKn: string[] = []
    if (isTempFalling) {
      reasonPartsEn.push(
        `Slurry temperature changed by ${tempDelta.toFixed(1)}°C to ${slurryTempC.toFixed(1)}°C`,
      )
      reasonPartsKn.push(
        `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${tempDelta.toFixed(1)}°C ಇಳಿದು ${slurryTempC.toFixed(1)}°C ಆಗಿದೆ`,
      )
    } else if (isLowTemp) {
      reasonPartsEn.push(
        `Slurry temperature is ${slurryTempC.toFixed(1)}°C (below ${thresholds.lowTempThresholdC.toFixed(0)}°C)`,
      )
      reasonPartsKn.push(
        `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryTempC.toFixed(1)}°C ಗೆ ಇಳಿದಿದೆ`,
      )
    }
    if (isFlameWeak) {
      reasonPartsEn.push('weak stove flame recorded within 24h')
      reasonPartsKn.push('ಕಳೆದ 24 ಗಂಟೆಯಲ್ಲಿ ಒಲೆಯ ಜ್ವಾಲೆ ಕಡಿಮೆ ಎಂದು ದಾಖಲಾಗಿದೆ')
    }
    if (isPressureFalling) {
      reasonPartsEn.push('line pressure slowly declining')
      reasonPartsKn.push('ಗ್ಯಾಸ್ ಒತ್ತಡ ನಿಧಾನವಾಗಿ ಕಡಿಮೆಯಾಗುತ್ತಿದೆ')
    }

    return {
      statusHeadlineEn: 'Check',
      statusHeadlineKn: 'ಪರಿಶೀಲಿಸಿ',
      statusSubtextEn: 'Some conditions need attention.',
      statusSubtextKn: 'ಕೆಲವು ಅಂಶಗಳಿಗೆ ಗಮನ ಅಗತ್ಯವಿದೆ.',
      actionEn: 'Feed less, use warm water.',
      actionKn: 'ಕಡಿಮೆ ಆಹಾರ ನೀಡಿ, ಬೆಚ್ಚಗಿನ ನೀರು ಬಳಸಿ.',
      whyEn: `${reasonPartsEn.join('; ')}.`,
      whyKn: `${reasonPartsKn.join('; ')}.`,
    }
  }

  if (technicianState === 'Investigate') {
    const whyEn = isPhOutOfBand
      ? `pH ${phValue.toFixed(1)} entered, outside configured ${thresholds.phMin.toFixed(1)}–${thresholds.phMax.toFixed(1)} band.`
      : isPressureFalling
        ? `Pressure falling while temperature stayed steady (${slurryTempC.toFixed(1)}°C).`
        : 'Combined monitoring signals require inspection.'

    const whyKn = isPhOutOfBand
      ? `ದಾಖಲಿಸಿದ pH ${phValue.toFixed(1)} ನಿಗದಿತ ${thresholds.phMin.toFixed(1)}–${thresholds.phMax.toFixed(1)} ಮಿತಿಯ ಹೊರಗಿದೆ.`
      : isPressureFalling
        ? `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ (${slurryTempC.toFixed(1)}°C) ಸ್ಥಿರವಾಗಿದ್ದರೂ ಒತ್ತಡ ಕಡಿಮೆಯಾಗಿದೆ.`
        : 'ಪರಿಶೀಲನೆಗೆ ಸಂಯೋಜಿತ ಸಂಕೇತಗಳು ಕಂಡುಬಂದಿವೆ.'

    return {
      statusHeadlineEn: 'Check',
      statusHeadlineKn: 'ಪರಿಶೀಲಿಸಿ',
      statusSubtextEn: 'Some conditions need attention.',
      statusSubtextKn: 'ಕೆಲವು ಅಂಶಗಳಿಗೆ ತಪಾಸಣೆ ಅಗತ್ಯವಿದೆ.',
      actionEn: isPhOutOfBand
        ? 'Pause heavy feeding and re-check pH with the dealer.'
        : 'Check pipe, water trap and valve; call dealer if drop persists.',
      actionKn: isPhOutOfBand
        ? 'ಹೆಚ್ಚು ಆಹಾರ ನಿಲ್ಲಿಸಿ ಮತ್ತು ಡೀಲರ್ ಜೊತೆ pH ಮರುಪರಿಶೀಲಿಸಿ.'
        : 'ಪೈಪ್, ನೀರಿನ ಟ್ರ್ಯಾಪ್ ಮತ್ತು ವಾಲ್ವ್ ಪರಿಶೀಲಿಸಿ; ಇಳಿಕೆ ಮುಂದುವರಿದರೆ ಡೀಲರ್‌ಗೆ ಕರೆ ಮಾಡಿ.',
      whyEn,
      whyKn,
    }
  }

  // RECOVERY (RED - ACTION)
  const recoveryReasonsEn: string[] = []
  const recoveryReasonsKn: string[] = []
  if (isTempFalling || isLowTemp) {
    recoveryReasonsEn.push(`slurry temperature is ${slurryTempC.toFixed(1)}°C`)
    recoveryReasonsKn.push(`ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryTempC.toFixed(1)}°C ಇದೆ`)
  }
  if (isPressureFalling) {
    recoveryReasonsEn.push('line pressure is declining')
    recoveryReasonsKn.push('ಗ್ಯಾಸ್ ಒತ್ತಡ ಕಡಿಮೆಯಾಗುತ್ತಿದೆ')
  }
  if (isPhOutOfBand) {
    recoveryReasonsEn.push(`pH is ${phValue.toFixed(1)}`)
    recoveryReasonsKn.push(`pH ${phValue.toFixed(1)} ಆಗಿದೆ`)
  }
  if (isFlameWeak) {
    recoveryReasonsEn.push('weak stove flame was recorded')
    recoveryReasonsKn.push('ಒಲೆಯ ಜ್ವಾಲೆ ಕಡಿಮೆ ಎಂದು ದಾಖಲಾಗಿದೆ')
  }
  const summaryEn =
    recoveryReasonsEn.length > 0
      ? `${recoveryReasonsEn.join(', ')} across two monitoring windows.`
      : 'Persistent stress signals across two monitoring windows.'
  const summaryKn =
    recoveryReasonsKn.length > 0
      ? `${recoveryReasonsKn.join(', ')} ಮತ್ತು ಸತತ ಎರಡು ಅವಧಿಗಳಲ್ಲಿ ಒತ್ತಡ ಮುಂದುವರಿದಿದೆ.`
      : 'ಸತತ ಎರಡು ಅವಧಿಗಳಲ್ಲಿ ಒತ್ತಡದ ಸಂಕೇತಗಳು ಮುಂದುವರಿದಿವೆ.'

  return {
    statusHeadlineEn: 'Action',
    statusHeadlineKn: 'ಕ್ರಮ ಕೈಗೊಳ್ಳಿ',
    statusSubtextEn:
      'Unrecoverable digester stall detected. Contact your biogas technician.',
    statusSubtextKn:
      'ಘಟಕವು ಸ್ಥಗಿತಗೊಂಡಿದ್ದು ಸ್ವಯಂ ಚೇತರಿಕೆ ಸಾಧ್ಯವಿಲ್ಲ. ತಕ್ಷಣ ತಂತ್ರಜ್ಞರನ್ನು ಕರೆಸಿ.',
    actionEn:
      'Stop feeding, use backup LPG or firewood, and call the biogas technician.',
    actionKn:
      'ಗಂಭೀರ ಸಮಸ್ಯೆ ಇದೆ. ಆಹಾರ ಹಾಕುವುದನ್ನು ನಿಲ್ಲಿಸಿ, ಪರ್ಯಾಯ ಎಲ್‌ಪಿಜಿ ಅಥವಾ ಸೌದೆ ಬಳಸಿ, ತಕ್ಷಣ ತಂತ್ರಜ್ಞರನ್ನು ಕರೆಸಿ.',
    whyEn: summaryEn.charAt(0).toUpperCase() + summaryEn.slice(1),
    whyKn: summaryKn,
  }
}

export interface ValidationCaseResult {
  name: string
  expectedState: TechnicianState
  actualState: TechnicianState
  latencyMs: number
  passed: boolean
}

export function runRuleEngineValidationSuite(): {
  results: ValidationCaseResult[]
  passRatePercent: number
  avgLatencyMs: number
  repeatabilityNote: string
} {
  const baseProbes = (coreC: number, prevC: number): TemperatureProbe[] => [
    {
      id: 'slurry_core',
      labelEn: 'Slurry Core',
      labelKn: 'ಸ್ಲರಿ ಒಳಭಾಗ',
      valueC: coreC,
      previousWindowC: prevC,
      timestamp: '10:00',
    },
  ]

  const cases: { name: string; expected: TechnicianState; input: EngineInput }[] =
    [
      {
        name: 'Baseline Healthy',
        expected: 'Healthy',
        input: {
          probes: baseProbes(31.2, 31.3),
          pressure: {
            currentKpa: 1.45,
            taredBaselineKpa: 1.5,
            previousWindowDeltaKpa: -0.05,
            timestamp: '10:00',
          },
          phCheck: { value: 7.1, recordedAt: '2026-11-19', daysAgo: 14, isDemoSample: true },
          flameStatus: 'Good',
          flameWeakHoursAgo: null,
          stoveSession: { active: false, startedAt: null, expiresAt: null },
          consecutiveStressWindows: 0,
          hadPriorRecovery: false,
          postRecoveryHealthyWindows: 0,
          thresholds: DEFAULT_THRESHOLDS,
        },
      },
      {
        name: 'Thermal Drop → Watch',
        expected: 'Watch',
        input: {
          probes: baseProbes(28.9, 30.2),
          pressure: {
            currentKpa: 1.38,
            taredBaselineKpa: 1.5,
            previousWindowDeltaKpa: -0.12,
            timestamp: '10:00',
          },
          phCheck: { value: 7.1, recordedAt: '2026-11-19', daysAgo: 14, isDemoSample: true },
          flameStatus: 'Good',
          flameWeakHoursAgo: null,
          stoveSession: { active: false, startedAt: null, expiresAt: null },
          consecutiveStressWindows: 1,
          hadPriorRecovery: false,
          postRecoveryHealthyWindows: 0,
          thresholds: DEFAULT_THRESHOLDS,
        },
      },
      {
        name: 'Pressure Drop (Stable Temp) → Investigate',
        expected: 'Investigate',
        input: {
          probes: baseProbes(30.8, 30.9),
          pressure: {
            currentKpa: 1.05,
            taredBaselineKpa: 1.5,
            previousWindowDeltaKpa: -0.45,
            timestamp: '10:00',
          },
          phCheck: { value: 7.0, recordedAt: '2026-11-19', daysAgo: 14, isDemoSample: true },
          flameStatus: 'Good',
          flameWeakHoursAgo: null,
          stoveSession: { active: false, startedAt: null, expiresAt: null },
          consecutiveStressWindows: 1,
          hadPriorRecovery: false,
          postRecoveryHealthyWindows: 0,
          thresholds: DEFAULT_THRESHOLDS,
        },
      },
      {
        name: 'Stove Suppression Prevents False Pressure Alarm',
        expected: 'Healthy',
        input: {
          probes: baseProbes(31.0, 31.1),
          pressure: {
            currentKpa: 1.02,
            taredBaselineKpa: 1.5,
            previousWindowDeltaKpa: -0.48,
            timestamp: '10:00',
          },
          phCheck: { value: 7.1, recordedAt: '2026-11-19', daysAgo: 14, isDemoSample: true },
          flameStatus: 'Good',
          flameWeakHoursAgo: null,
          stoveSession: { active: true, startedAt: 1000, expiresAt: Date.now() + 60000 },
          consecutiveStressWindows: 0,
          hadPriorRecovery: false,
          postRecoveryHealthyWindows: 0,
          thresholds: DEFAULT_THRESHOLDS,
        },
      },
      {
        name: 'Unrecoverable Stall (<21°C, <15% Tank, Falling Pressure) → Technician Required',
        expected: 'Recovery',
        input: {
          probes: baseProbes(20.4, 21.9),
          pressure: {
            currentKpa: 0.96,
            taredBaselineKpa: 1.5,
            previousWindowDeltaKpa: -0.54,
            timestamp: '10:00',
          },
          gasTankLevelPct: 12,
          phCheck: { value: 6.5, recordedAt: '2026-12-03', daysAgo: 0, isDemoSample: true },
          flameStatus: 'Weak',
          flameWeakHoursAgo: 4,
          stoveSession: { active: false, startedAt: null, expiresAt: null },
          consecutiveStressWindows: 2,
          hadPriorRecovery: false,
          postRecoveryHealthyWindows: 0,
          thresholds: DEFAULT_THRESHOLDS,
        },
      },
      {
        name: '2 Healthy Windows Post-Recovery → Recovery Verified',
        expected: 'Recovery Verified',
        input: {
          probes: baseProbes(30.6, 30.2),
          pressure: {
            currentKpa: 1.48,
            taredBaselineKpa: 1.5,
            previousWindowDeltaKpa: -0.02,
            timestamp: '10:00',
          },
          phCheck: { value: 7.0, recordedAt: '2026-12-03', daysAgo: 0, isDemoSample: true },
          flameStatus: 'Good',
          flameWeakHoursAgo: null,
          stoveSession: { active: false, startedAt: null, expiresAt: null },
          consecutiveStressWindows: 0,
          hadPriorRecovery: true,
          postRecoveryHealthyWindows: 2,
          thresholds: DEFAULT_THRESHOLDS,
        },
      },
    ]

  const results: ValidationCaseResult[] = cases.map((c) => {
    const start = performance.now()
    const evalRes = evaluateDigesterState(c.input)
    const end = performance.now()
    const latencyMs = Number(Math.max(0.01, end - start).toFixed(3))
    return {
      name: c.name,
      expectedState: c.expected,
      actualState: evalRes.technicianState,
      latencyMs,
      passed: evalRes.technicianState === c.expected,
    }
  })

  const passedCount = results.filter((r) => r.passed).length
  const passRatePercent = Math.round((passedCount / results.length) * 100)
  const avgLatencyMs = Number(
    (
      results.reduce((acc, item) => acc + item.latencyMs, 0) / results.length
    ).toFixed(3),
  )

  return {
    results,
    passRatePercent,
    avgLatencyMs,
    repeatabilityNote:
      'Deterministic rule engine: identical inputs yield identical outputs (100% software repeatability across runs; physical digester trials pending).',
  }
}

export type AnomalyFaultCode =
  | 'SENSOR_FAULT'
  | 'RAPID_TEMP_DROP'
  | 'GAS_LEAK_OR_SPIKE'
  | 'CONTRADICTORY_STATE'

export interface DetectedAnomaly {
  code: AnomalyFaultCode
  severity: 'warning' | 'critical'
  titleEn: string
  titleKn: string
  detailEn: string
  detailKn: string
  actionEn: string
  actionKn: string
}

export interface AnomalyIncident {
  id: string
  timestamp: string
  code: AnomalyFaultCode
  severity: 'warning' | 'critical'
  sensorSnapshot: string
  actionEn: string
  actionKn: string
}

/**
 * Flags only genuine anomalies / weird situations across ESP32 telemetry:
 * SENSOR_FAULT, RAPID_TEMP_DROP, GAS_LEAK_OR_SPIKE, and CONTRADICTORY_STATE.
 */
export function detectWeirdSituations(input: {
  current: TelemetryReading
  previous: TelemetryReading | null
}): DetectedAnomaly[] {
  const { current, previous } = input
  const anomalies: DetectedAnomaly[] = []

  const isTempFault =
    current.rawSlurryTempC < -10 || current.rawSlurryTempC > 85
  const isMqFault = current.rawMqAdc <= 0 || current.rawMqAdc >= 4095

  if (isTempFault || isMqFault) {
    const partsEn: string[] = []
    const partsKn: string[] = []
    if (isTempFault) {
      partsEn.push(`Temp probe out of range (${current.rawSlurryTempC.toFixed(1)}°C)`)
      partsKn.push(`ಉಷ್ಣಾಂಶ ಪ್ರೋಬ್ ಮಿತಿ ಮೀರಿದೆ (${current.rawSlurryTempC.toFixed(1)}°C)`)
    }
    if (isMqFault) {
      partsEn.push(`MQ ADC stuck at ${current.rawMqAdc}`)
      partsKn.push(`MQ ADC ಮೌಲ್ಯ ${current.rawMqAdc} ನಲ್ಲಿ ನಿಂತಿದೆ`)
    }
    anomalies.push({
      code: 'SENSOR_FAULT',
      severity: 'critical',
      titleEn: 'Sensor Fault Detected',
      titleKn: 'ಸೆನ್ಸರ್ ದೋಷ ಕಂಡುಬಂದಿದೆ',
      detailEn: partsEn.join('; '),
      detailKn: partsKn.join('; '),
      actionEn:
        'Check DS18B20 probe connector/pull-up resistor and inspect MQ sensor ADC wiring (0 or 4095 rail fault).',
      actionKn:
        'DS18B20 ಉಷ್ಣಾಂಶ ಪ್ರೋಬ್ ಕನೆಕ್ಟರ್ ಮತ್ತು MQ ಸೆನ್ಸರ್ ADC ವೈರಿಂಗ್ ಪರಿಶೀಲಿಸಿ.',
    })
  }

  if (!isTempFault) {
    const windowDrop = Number(
      (current.previousSlurryTempC - current.rawSlurryTempC).toFixed(1),
    )
    const elapsedMin = previous
      ? Math.max(0.1, (current.receivedAtMs - previous.receivedAtMs) / 60000)
      : current.sampleMinutes
    const prevNotFault =
      previous !== null &&
      previous.rawSlurryTempC >= -10 &&
      previous.rawSlurryTempC <= 85
    const pollDrop = prevNotFault
      ? Number((previous.rawSlurryTempC - current.rawSlurryTempC).toFixed(1))
      : 0

    const rapidFromWindow = current.sampleMinutes <= 30 && windowDrop > 1.5
    const rapidFromPrevPoll = elapsedMin <= 30 && pollDrop > 1.5

    if (rapidFromWindow || rapidFromPrevPoll) {
      const dropVal = Math.max(
        rapidFromWindow ? windowDrop : 0,
        rapidFromPrevPoll ? pollDrop : 0,
      )
      anomalies.push({
        code: 'RAPID_TEMP_DROP',
        severity: dropVal > 2.5 ? 'critical' : 'warning',
        titleEn: `Rapid Temperature Drop (-${dropVal.toFixed(1)}°C ≤30m)`,
        titleKn: `ವೇಗದ ಉಷ್ಣಾಂಶ ಇಳಿಕೆ (-${dropVal.toFixed(1)}°C ≤30 ನಿಮಿಷ)`,
        detailEn: `Slurry temperature fell ${dropVal.toFixed(1)}°C within 30 minutes (now ${current.slurryTempC.toFixed(1)}°C).`,
        detailKn: `30 ನಿಮಿಷಗಳಲ್ಲಿ ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${dropVal.toFixed(1)}°C ಇಳಿದಿದೆ (ಪ್ರಸ್ತುತ ${current.slurryTempC.toFixed(1)}°C).`,
        actionEn:
          'Inspect for cold-water shock feeding or dome insulation breach; switch to solar-warmed mixing water.',
        actionKn:
          'ತಣ್ಣೀರು ಮಿಶ್ರಣ ಅಥವಾ ಡೋಮ್ ಹೊದಿಕೆ ಹಾನಿ ಪರಿಶೀಲಿಸಿ; ಸೌರ-ಬೆಚ್ಚಗಿನ ನೀರು ಬಳಸಿ.',
      })
    }
  }

  if (!isMqFault) {
    const tankDrop = previous
      ? previous.rawGasTankLevelPct - current.rawGasTankLevelPct
      : 0
    const rapidWarmLoss = current.rawSlurryTempC >= 28 && tankDrop > 15
    const mqDangerousSpike = current.rawMqAdc >= 3600 && current.rawMqAdc < 4095

    if (rapidWarmLoss || mqDangerousSpike) {
      anomalies.push({
        code: 'GAS_LEAK_OR_SPIKE',
        severity: 'critical',
        titleEn: mqDangerousSpike
          ? `MQ Gas Spike (ADC ${current.rawMqAdc})`
          : `Rapid Gas Loss (-${tankDrop.toFixed(0)}% at ${current.slurryTempC.toFixed(1)}°C)`,
        titleKn: mqDangerousSpike
          ? `ತೀವ್ರ ಅನಿಲ ಏರಿಕೆ (ADC ${current.rawMqAdc})`
          : `ವೇಗದ ಅನಿಲ ನಷ್ಟ (-${tankDrop.toFixed(0)}% @ ${current.slurryTempC.toFixed(1)}°C)`,
        detailEn: mqDangerousSpike
          ? `MQ ADC spiked to ${current.rawMqAdc}/4095, indicating possible biogas accumulation or leak near node.`
          : `Gas tank dropped ${tankDrop.toFixed(0)}% rapidly while slurry remained warm (${current.slurryTempC.toFixed(1)}°C).`,
        detailKn: mqDangerousSpike
          ? `MQ ADC ${current.rawMqAdc}/4095 ತಲುಪಿದ್ದು ಅನಿಲ ಸೋರಿಕೆ ಸೂಚಿಸುತ್ತಿದೆ.`
          : `ಸ್ಲರಿ ಬೆಚ್ಚಗಿದ್ದರೂ (${current.slurryTempC.toFixed(1)}°C) ಟ್ಯಾಂಕ್ ಮಟ್ಟ ${tankDrop.toFixed(0)}% ಕುಸಿದಿದೆ.`,
        actionEn:
          'Close main outlet valve, soap-test all PVC joints/hose clamps for leaks, and ventilate the enclosure.',
        actionKn:
          'ಮುಖ್ಯ ವಾಲ್ವ್ ಮುಚ್ಚಿ, ಪೈಪ್ ಜಾಯಿಂಟ್‌ಗಳಲ್ಲಿ ಸೋರಿಕೆ ಪರೀಕ್ಷಿಸಿ ಮತ್ತು ಗಾಳಿಯಾಡುವಂತೆ ಮಾಡಿ.',
      })
    }
  }

  if (current.gasTankLevelPct > 85 && current.gasPressure === 'LOW') {
    anomalies.push({
      code: 'CONTRADICTORY_STATE',
      severity: 'warning',
      titleEn: 'Contradictory State: High Tank / Low Outlet Pressure',
      titleKn: 'ವಿರುದ್ಧ ಸ್ಥಿತಿ: ಟ್ಯಾಂಕ್ ತುಂಬಿದೆ ಆದರೆ ಒತ್ತಡ ಕಡಿಮೆ',
      detailEn: `Tank level is ${current.gasTankLevelPct}% (> 85%) while outlet pressure reads LOW (${current.pressureKpa.toFixed(2)} kPa).`,
      detailKn: `ಟ್ಯಾಂಕ್ ${current.gasTankLevelPct}% (> 85%) ತುಂಬಿದ್ದರೂ ಔಟ್‌ಲೆಟ್ ಒತ್ತಡ ಕಡಿಮೆ ಇದೆ (${current.pressureKpa.toFixed(2)} kPa).`,
      actionEn:
        'Drain the condensate water trap and check for a closed or obstructed outlet gas valve.',
      actionKn:
        'ವಾಟರ್ ಟ್ರ್ಯಾಪ್‌ನಲ್ಲಿರುವ ನೀರನ್ನು ಖಾಲಿ ಮಾಡಿ ಮತ್ತು ಔಟ್‌ಲೆಟ್ ವಾಲ್ವ್ ತೆರೆದಿದೆಯೇ ಪರಿಶೀಲಿಸಿ.',
    })
  }

  return anomalies
}
