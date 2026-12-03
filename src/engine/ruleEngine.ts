import type {
  FarmerStatus,
  FiredSignal,
  FlameStatus,
  PhCheck,
  PressureReading,
  RuleEngineEvaluation,
  RuleThresholds,
  StoveSession,
  TechnicianState,
  TemperatureProbe,
} from '../types/bioguard'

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

export function evaluateDigesterState(input: EngineInput): RuleEngineEvaluation {
  const {
    probes,
    pressure,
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

  // Evaluate Technician State according to rule hierarchy
  let technicianState: TechnicianState = 'Healthy'

  const effectiveWindows =
    firedSignals.length >= 2 ? Math.max(consecutiveStressWindows, 1) : 0

  if (firedSignals.length === 0) {
    if (hadPriorRecovery && postRecoveryHealthyWindows >= 2) {
      technicianState = 'Recovery Verified'
    } else {
      technicianState = 'Healthy'
    }
  } else if (firedSignals.length >= 2 && consecutiveStressWindows >= 2) {
    technicianState = 'Recovery'
  } else if (
    (isPressureFalling && !isTempFalling && !isLowTemp) ||
    isPhOutOfBand
  ) {
    technicianState = 'Investigate'
  } else if (isTempFalling || isPressureFalling || isLowTemp || isFlameWeak) {
    technicianState = 'Watch'
  }

  // If multiple signals just appeared in current interaction (e.g. user logged Weak Flame on top of Watch)
  if (
    technicianState !== 'Recovery' &&
    firedSignals.length >= 2 &&
    effectiveWindows >= 2
  ) {
    technicianState = 'Recovery'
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
    firedSignals,
    pressureSuppressed,
    gasAvailability,
    ...guidance,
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
  return {
    statusHeadlineEn: 'Action',
    statusHeadlineKn: 'ಕ್ರಮ ಕೈಗೊಳ್ಳಿ',
    statusSubtextEn:
      'Persistent stress signals detected. Contact your biogas technician.',
    statusSubtextKn:
      'ನಿರಂತರ ಒತ್ತಡದ ಸಂಕೇತಗಳು ಕಂಡುಬಂದಿವೆ. ತಂತ್ರಜ್ಞರನ್ನು ಸಂಪರ್ಕಿಸಿ.',
    actionEn: 'Stop feeding today and call the dealer.',
    actionKn: 'ಇಂದು ಆಹಾರ ನೀಡುವುದನ್ನು ನಿಲ್ಲಿಸಿ ಮತ್ತು ಡೀಲರ್‌ಗೆ ಕರೆ ಮಾಡಿ.',
    whyEn: `Slurry temperature has fallen to ${slurryTempC.toFixed(1)}°C with persistent stress signals across two monitoring windows.`,
    whyKn: `ಸ್ಲರಿ ಉಷ್ಣಾಂಶ ${slurryTempC.toFixed(1)}°C ಗೆ ಇಳಿದಿದ್ದು, ಸತತ ಎರಡು ಅವಧಿಗಳಲ್ಲಿ ಒತ್ತಡ ಮುಂದುವರಿದಿದೆ.`,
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
        name: 'Persistent Multi-Signal Stress → Recovery',
        expected: 'Recovery',
        input: {
          probes: baseProbes(26.0, 27.4),
          pressure: {
            currentKpa: 1.04,
            taredBaselineKpa: 1.5,
            previousWindowDeltaKpa: -0.46,
            timestamp: '10:00',
          },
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
