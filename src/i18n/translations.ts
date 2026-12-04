import type { Language } from '../types/bioguard'

export interface Translations {
  nav: {
    demo: string
    evidence: string
    limits: string
    langToggleLabel: string
  }
  hero: {
    line1: string
    line2: string
    line3: string
    line4: string
    subtext: string
    primaryCta: string
    secondaryCta: string
  }
  demo: {
    heading: string
    subtext: string
    legend: {
      natural: string
      farmer: string
      bioguard: string
      helps: string
      hurts: string
    }
    sceneLabels: {
      coldWeather: string
      solarWater: string
      feeding: string
      slurry: string
      pressure: string
      pressureStable: string
      pressureLow: string
      pressureStoveUse: string
      bioguardNode: string
      stoveFlame: string
      lpgFirewood: string
      abandonedPlants: string
    }
    farmerBoxTitle: string
    actionLabel: string
    whyTitle: string
    internalStateLabel: string
    signalsPersistedNote: string
    noWarningSignals: string
    timelineTitle: string
    lightSectionTitle: string
    lights: {
      normalTitle: string
      normalDesc: string
      checkTitle: string
      checkDesc: string
      actionTitle: string
      actionDesc: string
    }
    threeButtonsCaption: string
    openTechDrawer: string
    closeTechDrawer: string
    listenKannada: string
    audioUnavailable: string
    audioPlaying: string
    stoveSuppressed: string
    fedBtn: string
    flameWeakBtn: string
    stoveBtn: string
    resetBtn: string
    loggedNotice: string
    currentReadings: {
      title: string
      warmthLabel: string
      pressureLabel: string
      gasInTankLabel: string
      pressureOk: string
      pressureLow: string
      pressureStoveActive: string
      tempLow: string
      tempDropping: string
      tempNormal: string
      tempWarm: string
      tankLow: string
      tankModerate: string
      tankGood: string
      minutesShort: string
      liveConnecting: string
      liveEsp32: string
      liveSimulator: string
    }
  }
  technicianDrawer: {
    probesTitle: string
    pressureTitle: string
    baselineLabel: string
    deltaLabel: string
    phFormTitle: string
    phValueLabel: string
    phDateLabel: string
    phNoteLabel: string
    phSubmit: string
    phBandNote: string
    phError: string
    phSaved: string
    chartTitle: string
    chartBadge: string
    chartSlurryLabel: string
    chartOutsideLabel: string
    exportCsv: string
    thresholdsTitle: string
    thresholdsNote: string
    tempDropLabel: string
    lowTempLabel: string
    pressureDropLabel: string
    phMinLabel: string
    phMaxLabel: string
  }
  evidence: {
    heading: string
    subtext: string
    cards: string[]
    scenariosHeading: string
    colScenario: string
    colExpected: string
    colMeasured: string
    rows: {
      scenario: string
      expected: string
      measured: string
    }[]
    hassanHeading: string
    hassanPlaceholder: string
  }
  howItWorks: {
    heading: string
    body: string
    model: string
  }
  limits: {
    heading: string
    bullets: string[]
  }
  next: {
    heading: string
    body: string
  }
  footer: {
    line: string
  }
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    nav: {
      demo: 'Demo',
      evidence: 'Evidence',
      limits: 'Limits',
      langToggleLabel: 'ಕನ್ನಡ',
    },
    hero: {
      line1: 'The farmer reads a',
      line2: 'flame to guess.',
      line3: 'BIOGUARD shows what',
      line4: 'is happening inside.',
      subtext:
        'A low-cost retrofit for small biogas plants. It watches temperature and gas pressure, warns early, says what to do, and checks that it worked.',
      primaryCta: 'Try the live demo',
      secondaryCta: 'See the evidence',
    },
    demo: {
      heading: 'What happens when the weather turns cold',
      subtext:
        'Pick a scenario. The scene, the box lights and the explanation change together. Values are illustrative demo data.',
      legend: {
        natural: 'Natural influence',
        farmer: 'Farmer action',
        bioguard: 'BIOGUARD',
        helps: 'Helps',
        hurts: 'Hurts',
      },
      sceneLabels: {
        coldWeather: 'Cold weather',
        solarWater: 'Solar-warmed water',
        feeding: 'Feeding',
        slurry: 'Slurry',
        pressure: 'Pressure',
        pressureStable: 'Pressure OK',
        pressureLow: 'Pressure ↓',
        pressureStoveUse: 'Stove active',
        bioguardNode: 'BIOGUARD node',
        stoveFlame: 'Stove flame',
        lpgFirewood: 'LPG and firewood',
        abandonedPlants: 'Abandoned plants',
      },
      farmerBoxTitle: 'Farmer box',
      actionLabel: 'ACTION',
      whyTitle: 'Why? (technician view)',
      internalStateLabel: 'Internal state',
      signalsPersistedNote: 'Signals persisted for two windows',
      noWarningSignals: 'No warning signals in the current monitoring window',
      timelineTitle: 'Event timeline',
      lightSectionTitle: 'The farmer sees a light, not a chart',
      lights: {
        normalTitle: 'Normal',
        normalDesc: 'Feed as usual.',
        checkTitle: 'Check',
        checkDesc: 'Feed less, use warm water.',
        actionTitle: 'Action',
        actionDesc: 'Stop feeding, use LPG/firewood, call technician.',
      },
      threeButtonsCaption:
        'Three buttons: FED, FLAME WEAK, STOVE. No app, no login, no internet.',
      openTechDrawer: 'Inspect technician probes, 24h chart & manual pH entry',
      closeTechDrawer: 'Hide technician probes, 24h chart & manual pH entry',
      listenKannada: 'Kannada audio',
      audioUnavailable: 'Recorded Kannada audio file not provided yet',
      audioPlaying: 'Playing...',
      stoveSuppressed: 'STOVE window active — pressure alarms paused:',
      fedBtn: 'FED',
      flameWeakBtn: 'FLAME WEAK',
      stoveBtn: 'STOVE',
      resetBtn: 'Reset',
      loggedNotice: 'Recorded:',
      currentReadings: {
        title: 'Current Readings',
        warmthLabel: 'Digester Warmth',
        pressureLabel: 'Gas Sensor (MQ)',
        gasInTankLabel: 'Gas Chamber Qty (Est.)',
        pressureOk: 'Normal',
        pressureLow: 'Low',
        pressureStoveActive: 'Stove active',
        tempLow: 'Low',
        tempDropping: 'Dropping',
        tempNormal: 'Normal',
        tempWarm: 'Warm',
        tankLow: 'Low',
        tankModerate: 'Moderate',
        tankGood: 'Good',
        minutesShort: 'min',
        liveConnecting: 'Connecting to ESP32…',
        liveEsp32: 'Live ESP32 connected',
        liveSimulator: 'ESP32 offline · Fallback simulator',
      },
    },
    technicianDrawer: {
      probesTitle: 'Live probe channels (demo values)',
      pressureTitle: 'Gas line pressure',
      baselineLabel: 'Tared baseline:',
      deltaLabel: 'Delta:',
      phFormTitle: 'Manual technician pH entry',
      phValueLabel: 'pH value (0.0 – 14.0)',
      phDateLabel: 'Date & time',
      phNoteLabel: 'Note (optional)',
      phSubmit: 'Record pH',
      phBandNote: 'Configured starting band: 6.8–7.4 (calibrate per plant).',
      phError: 'Enter a pH between 0.0 and 14.0.',
      phSaved: 'pH recorded and state re-evaluated.',
      chartTitle: '24-hour temperature curve (illustrative demo data)',
      chartBadge: 'ILLUSTRATIVE DATA',
      chartSlurryLabel: 'Slurry °C',
      chartOutsideLabel: 'Outside °C',
      exportCsv: 'Export CSV',
      thresholdsTitle: 'Configurable starting thresholds',
      thresholdsNote:
        'Configured thresholds are starting values, to be calibrated per plant.',
      tempDropLabel: 'Temp drop (°C)',
      lowTempLabel: 'Low temp (°C)',
      pressureDropLabel: 'Pressure drop (kPa)',
      phMinLabel: 'pH min',
      phMaxLabel: 'pH max',
    },
    evidence: {
      heading: 'Evidence',
      subtext:
        'Every number here comes from our own test runs. Pending items are marked.',
      cards: [
        'Cooling test: bare vs insulated and solar-warmed. Add chart.',
        'Solar warmer: outlet water vs ambient over a full day. Add graph.',
        'Pressure channel: applied vs measured. Add plot.',
        'pH calibration with 4.0 and 7.0 buffers. Add photo.',
      ],
      scenariosHeading: 'Decision-engine scenarios',
      colScenario: 'Scenario',
      colExpected: 'Expected',
      colMeasured: 'Measured',
      rows: [
        { scenario: 'Stable', expected: 'Healthy', measured: 'Pending' },
        {
          scenario: 'Temperature falling',
          expected: 'Watch',
          measured: 'Pending',
        },
        {
          scenario: 'Pressure falling, temperature stable',
          expected: 'Investigate',
          measured: 'Pending',
        },
        {
          scenario: 'Signals persist',
          expected: 'Recovery',
          measured: 'Pending',
        },
        {
          scenario: 'Signals return to normal',
          expected: 'Recovery verified',
          measured: 'Pending',
        },
      ],
      hassanHeading: 'From a farmer near Hassan',
      hassanPlaceholder: 'Add one real quote and photo after your visit.',
    },
    howItWorks: {
      heading: 'How it works',
      body: 'Sense, diagnose, advise, intervene, verify. The warmer removes the cause of cold slurry. The box detects what still goes wrong, explains it, and confirms recovery. It never controls the plant by itself.',
      model:
        'Proposed model: retrofit hardware with an optional dealer service plan. Pricing will be set after the real parts cost and dealer interviews.',
    },
    limits: {
      heading: 'Honest limits',
      bullets: [
        'Pressure is a supporting signal, not a methane yield measurement.',
        'The prototype is tested on air and simulants. Real plants need a water trap, a gas filter and dealer installation.',
        'Temperature and pressure alone cannot confirm overload, so we give a stress warning and technician-guided checks.',
        'Thresholds are configurable starting values, to be calibrated per plant.',
      ],
    },
    next: {
      heading: 'Next, not built yet',
      body: 'SMS alert to the dealer after three days in Action, weather warning, village overview for dealers, solar-powered node.',
    },
    footer: {
      line: 'BIOGUARD | MakeForX, Clean Energy, case CE 08 Cold Biogas | Team: [add names] | Contact: [add team email]',
    },
  },

  kn: {
    nav: {
      demo: 'ಡೆಮೊ',
      evidence: 'ಪುರಾವೆ',
      limits: 'ಮಿತಿಗಳು',
      langToggleLabel: 'English',
    },
    hero: {
      line1: 'ರೈತರು ಒಲೆಯ ಜ್ವಾಲೆ ನೋಡಿ',
      line2: 'ಊಹೆ ಮಾಡುತ್ತಾರೆ.',
      line3: 'ಒಳಗೆ ಏನಾಗುತ್ತಿದೆ ಎಂದು',
      line4: 'BIOGUARD ತೋರಿಸುತ್ತದೆ.',
      subtext:
        'ಸಣ್ಣ ಬಯೋಗ್ಯಾಸ್ ಘಟಕಗಳಿಗೆ ಕಡಿಮೆ ವೆಚ್ಚದ ರೆಟ್ರೋಫಿಟ್ ಸಾಧನ. ಇದು ಉಷ್ಣಾಂಶ ಮತ್ತು ಗ್ಯಾಸ್ ಒತ್ತಡವನ್ನು ಗಮನಿಸಿ, ಮುಂಚಿತವಾಗಿ ಎಚ್ಚರಿಸಿ, ಏನು ಮಾಡಬೇಕೆಂದು ಹೇಳುತ್ತದೆ ಮತ್ತು ಚೇತರಿಕೆಯನ್ನು ದೃಢೀಕರಿಸುತ್ತದೆ.',
      primaryCta: 'ಲೈವ್ ಡೆಮೊ ನೋಡಿ',
      secondaryCta: 'ಪುರಾವೆ ನೋಡಿ',
    },
    demo: {
      heading: 'ಹವಾಮಾನ ತಂಪಾದಾಗ ಏನಾಗುತ್ತದೆ',
      subtext:
        'ಒಂದು ಸನ್ನಿವೇಶವನ್ನು ಆಯ್ಕೆಮಾಡಿ. ದೃಶ್ಯ, ಬಾಕ್ಸ್ ದೀಪಗಳು ಮತ್ತು ವಿವರಣೆ ಒಟ್ಟಿಗೆ ಬದಲಾಗುತ್ತವೆ. ಮೌಲ್ಯಗಳು ಮಾದರಿ ಡೆಮೊ ದತ್ತಾಂಶಗಳಾಗಿವೆ.',
      legend: {
        natural: 'ಪ್ರಾಕೃತಿಕ ಪ್ರಭಾವ',
        farmer: 'ರೈತರ ಕ್ರಮ',
        bioguard: 'BIOGUARD',
        helps: 'ಸಹಾಯ',
        hurts: 'ತೊಂದರೆ',
      },
      sceneLabels: {
        coldWeather: 'ತಂಪು ಹವಾಮಾನ',
        solarWater: 'ಸೌರ-ಬೆಚ್ಚಗಿನ ನೀರು',
        feeding: 'ಗೊಬ್ಬರ ಆಹಾರ',
        slurry: 'ಸ್ಲರಿ',
        pressure: 'ಒತ್ತಡ',
        pressureStable: 'ಒತ್ತಡ ಸ್ಥಿರ',
        pressureLow: 'ಒತ್ತಡ ↓',
        pressureStoveUse: 'ಒಲೆ ಬಳಕೆ',
        bioguardNode: 'BIOGUARD ಸಾಧನ',
        stoveFlame: 'ಒಲೆಯ ಜ್ವಾಲೆ',
        lpgFirewood: 'ಎಲ್‌ಪಿಜಿ ಮತ್ತು ಸೌದೆ',
        abandonedPlants: 'ಬಳಕೆಯಿಲ್ಲದ ಘಟಕಗಳು',
      },
      farmerBoxTitle: 'ರೈತರ ಬಾಕ್ಸ್',
      actionLabel: 'ಕ್ರಮ',
      whyTitle: 'ಏಕೆ? (ತಂತ್ರಜ್ಞರ ನೋಟ)',
      internalStateLabel: 'ಆಂತರಿಕ ಸ್ಥಿತಿ',
      signalsPersistedNote: 'ಸತತ ಎರಡು ಅವಧಿಗಳಲ್ಲಿ ಸಂಕೇತಗಳು ಮುಂದುವರಿದಿವೆ',
      noWarningSignals: 'ಪ್ರಸ್ತುತ ಅವಧಿಯಲ್ಲಿ ಯಾವುದೇ ಎಚ್ಚರಿಕೆ ಸಂಕೇತಗಳಿಲ್ಲ',
      timelineTitle: 'ಘಟನೆಗಳ ಕಾಲಾನುಕ್ರಮ',
      lightSectionTitle: 'ರೈತರು ಗ್ರಾಫ್ ಅಲ್ಲ, ದೀಪವನ್ನು ನೋಡುತ್ತಾರೆ',
      lights: {
        normalTitle: 'ಸಾಮಾನ್ಯ',
        normalDesc: 'ಸಾಮಾನ್ಯದಂತೆ ಆಹಾರ ನೀಡಿ.',
        checkTitle: 'ಪರಿಶೀಲಿಸಿ',
        checkDesc: 'ಕಡಿಮೆ ಆಹಾರ ನೀಡಿ, ಬೆಚ್ಚಗಿನ ನೀರು ಬಳಸಿ.',
        actionTitle: 'ಕ್ರಮ',
        actionDesc: 'ಆಹಾರ ನಿಲ್ಲಿಸಿ, ಎಲ್‌ಪಿಜಿ/ಸೌದೆ ಬಳಸಿ, ತಂತ್ರಜ್ಞರನ್ನು ಕರೆಸಿ.',
      },
      threeButtonsCaption:
        'ಮೂರು ಬಟನ್‌ಗಳು: FED, FLAME WEAK, STOVE. ಆ್ಯಪ್ ಇಲ್ಲ, ಲಾಗಿನ್ ಇಲ್ಲ, ಇಂಟರ್ನೆಟ್ ಇಲ್ಲ.',
      openTechDrawer: 'ತಂತ್ರಜ್ಞರ ಪ್ರೋಬ್‌ಗಳು, 24ಗಂ ಗ್ರಾಫ್ ಮತ್ತು pH ದಾಖಲಾತಿ ನೋಡಿ',
      closeTechDrawer: 'ತಂತ್ರಜ್ಞರ ಪ್ರೋಬ್‌ಗಳು, 24ಗಂ ಗ್ರಾಫ್ ಮತ್ತು pH ದಾಖಲಾತಿ ಮುಚ್ಚಿ',
      listenKannada: 'ಕನ್ನಡ ಧ್ವನಿ',
      audioUnavailable: 'ಕನ್ನಡ ಧ್ವನಿ ಮುದ್ರಣ ಇನ್ನೂ ಸೇರಿಸಲಾಗಿಲ್ಲ',
      audioPlaying: 'ಕೇಳಿಸಲಾಗುತ್ತಿದೆ...',
      stoveSuppressed: 'STOVE ಅವಧಿ ಚಾಲ್ತಿಯಲ್ಲಿದೆ — ಒತ್ತಡ ಎಚ್ಚರಿಕೆ ವಿರಾಮ:',
      fedBtn: 'FED',
      flameWeakBtn: 'FLAME WEAK',
      stoveBtn: 'STOVE',
      resetBtn: 'ಮರುಹೊಂದಿಸಿ',
      loggedNotice: 'ದಾಖಲಾಗಿದೆ:',
      currentReadings: {
        title: 'ಪ್ರಸ್ತುತ ಮಾಹಿತಿ',
        warmthLabel: 'ಗುಂಡಿಯ ಉಷ್ಣತೆ',
        pressureLabel: 'ಗ್ಯಾಸ್ ಸೆನ್ಸರ್ (MQ)',
        gasInTankLabel: 'ಗ್ಯಾಸ್ ಸಂಗ್ರಹ ಪ್ರಮಾಣ (ಅಂದಾಜು)',
        pressureOk: 'ಸಾಮಾನ್ಯ',
        pressureLow: 'ಕಡಿಮೆ',
        pressureStoveActive: 'ಒಲೆ ಬಳಕೆ',
        tempLow: 'ಕಡಿಮೆ',
        tempDropping: 'ಇಳಿಕೆಯಲ್ಲಿದೆ',
        tempNormal: 'ಸಾಮಾನ್ಯ',
        tempWarm: 'ಬೆಚ್ಚಗೆ',
        tankLow: 'ಕಡಿಮೆ',
        tankModerate: 'ಮಧ್ಯಮ',
        tankGood: 'ಚೆನ್ನಾಗಿದೆ',
        minutesShort: 'ನಿಮಿಷ',
        liveConnecting: 'ESP32 ಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ…',
        liveEsp32: 'ESP32 ನೇರ ಸಂಪರ್ಕದಲ್ಲಿದೆ',
        liveSimulator: 'ESP32 ಸಂಪರ್ಕವಿಲ್ಲ · ಸಿಮ್ಯುಲೇಟರ್ ಚಾಲನೆಯಲ್ಲಿದೆ',
      },
    },
    technicianDrawer: {
      probesTitle: 'ಪ್ರೋಬ್ ಚಾನೆಲ್‌ಗಳು (ಡೆಮೊ ಮೌಲ್ಯಗಳು)',
      pressureTitle: 'ಗ್ಯಾಸ್ ಲೈನ್ ಒತ್ತಡ',
      baselineLabel: 'ಮೂಲ ಮಟ್ಟ:',
      deltaLabel: 'ವ್ಯತ್ಯಾಸ:',
      phFormTitle: 'ತಂತ್ರಜ್ಞರ pH ದಾಖಲಾತಿ',
      phValueLabel: 'pH ಮೌಲ್ಯ (0.0 – 14.0)',
      phDateLabel: 'ದಿನಾಂಕ ಮತ್ತು ಸಮಯ',
      phNoteLabel: 'ಟಿಪ್ಪಣಿ (ಐಚ್ಛಿಕ)',
      phSubmit: 'pH ದಾಖಲಿಸಿ',
      phBandNote: 'ನಿಗದಿತ ಮಿತಿ: 6.8–7.4 (ಪ್ರತಿ ಘಟಕಕ್ಕೆ ಕ್ಯಾಲಿಬ್ರೇಟ್ ಮಾಡಿ).',
      phError: '0.0 ರಿಂದ 14.0 ಒಳಗಿನ pH ನಮೂದಿಸಿ.',
      phSaved: 'pH ದಾಖಲಾಗಿದೆ ಮತ್ತು ಸ್ಥಿತಿ ಮರುಮೌಲ್ಯಮಾಪನಗೊಂಡಿದೆ.',
      chartTitle: '24-ಗಂಟೆಯ ಉಷ್ಣಾಂಶ ರೇಖೆ (ಮಾದರಿ ಡೆಮೊ ದತ್ತಾಂಶ)',
      chartBadge: 'ಮಾದರಿ ದತ್ತಾಂಶ',
      chartSlurryLabel: 'ಸ್ಲರಿ °C',
      chartOutsideLabel: 'ಹೊರಗಿನ °C',
      exportCsv: 'CSV ಡೌನ್‌ಲೋಡ್',
      thresholdsTitle: 'ಹೊಂದಿಸಬಹುದಾದ ಆರಂಭಿಕ ಮಿತಿಗಳು',
      thresholdsNote: 'ನಿಗದಿತ ಮಿತಿಗಳು ಆರಂಭಿಕ ಮೌಲ್ಯಗಳು, ಪ್ರತಿ ಘಟಕಕ್ಕೆ ಕ್ಯಾಲಿಬ್ರೇಟ್ ಮಾಡಬೇಕು.',
      tempDropLabel: 'ಉಷ್ಣಾಂಶ ಇಳಿಕೆ (°C)',
      lowTempLabel: 'ಕಡಿಮೆ ಉಷ್ಣಾಂಶ (°C)',
      pressureDropLabel: 'ಒತ್ತಡ ಇಳಿಕೆ (kPa)',
      phMinLabel: 'ಕನಿಷ್ಠ pH',
      phMaxLabel: 'ಗರಿಷ್ಠ pH',
    },
    evidence: {
      heading: 'ಪುರಾವೆ',
      subtext:
        'ಇಲ್ಲಿರುವ ಪ್ರತಿಯೊಂದು ಸಂಖ್ಯೆಯೂ ನಮ್ಮದೇ ಪರೀಕ್ಷೆಗಳಿಂದ ಬಂದಿದೆ. ಬಾಕಿ ಇರುವವುಗಳನ್ನು ಗುರುತಿಸಲಾಗಿದೆ.',
      cards: [
        'ತಂಪಾಗುವಿಕೆ ಪರೀಕ್ಷೆ: ಬರೀ ಪಾತ್ರೆ vs ಹೊದಿಕೆ ಮತ್ತು ಸೌರ-ಬೆಚ್ಚಗಾದ ಪಾತ್ರೆ. ಚಾರ್ಟ್ ಸೇರಿಸಿ.',
        'ಸೌರ ವಾರ್ಮರ್: ದಿನಪೂರ್ತಿ ಹೊರಬರುವ ನೀರು vs ವಾತಾವರಣ ಉಷ್ಣಾಂಶ. ಗ್ರಾಫ್ ಸೇರಿಸಿ.',
        'ಒತ್ತಡ ಚಾನೆಲ್: ನೀಡಿದ vs ಅಳೆದ ಮೌಲ್ಯ. ಪ್ಲಾಟ್ ಸೇರಿಸಿ.',
        '4.0 ಮತ್ತು 7.0 ಬಫರ್‌ಗಳೊಂದಿಗೆ pH ಕ್ಯಾಲಿಬ್ರೇಷನ್. ಫೋಟೋ ಸೇರಿಸಿ.',
      ],
      scenariosHeading: 'ನಿರ್ಧಾರ-ಎಂಜಿನ್ ಸನ್ನಿವೇಶಗಳು',
      colScenario: 'ಸನ್ನಿವೇಶ',
      colExpected: 'ನಿರೀಕ್ಷಿತ',
      colMeasured: 'ಅಳೆದದ್ದು',
      rows: [
        { scenario: 'ಸ್ಥಿರ ಸ್ಥಿತಿ', expected: 'Healthy', measured: 'ಬಾಕಿ ಇದೆ' },
        { scenario: 'ಉಷ್ಣಾಂಶ ಇಳಿಕೆ', expected: 'Watch', measured: 'ಬಾಕಿ ಇದೆ' },
        {
          scenario: 'ಒತ್ತಡ ಇಳಿಕೆ, ಉಷ್ಣಾಂಶ ಸ್ಥಿರ',
          expected: 'Investigate',
          measured: 'ಬಾಕಿ ಇದೆ',
        },
        {
          scenario: 'ಸಂಕೇತಗಳು ಮುಂದುವರಿಕೆ',
          expected: 'Recovery',
          measured: 'ಬಾಕಿ ಇದೆ',
        },
        {
          scenario: 'ಸಂಕೇತಗಳು ಸಾಮಾನ್ಯಕ್ಕೆ ಮರಳಿದಾಗ',
          expected: 'Recovery verified',
          measured: 'ಬಾಕಿ ಇದೆ',
        },
      ],
      hassanHeading: 'ಹಾಸನದ ಬಳಿಯ ರೈತರಿಂದ',
      hassanPlaceholder: 'ಭೇಟಿಯ ನಂತರ ಒಂದು ನಿಜವಾದ ಮಾತು ಮತ್ತು ಫೋಟೋ ಸೇರಿಸಿ.',
    },
    howItWorks: {
      heading: 'ಇದು ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ',
      body: 'ಗ್ರಹಿಸಿ, ವಿಶ್ಲೇಷಿಸಿ, ಸಲಹೆ ನೀಡಿ, ಕ್ರಮ ಕೈಗೊಳ್ಳಿ, ದೃಢೀಕರಿಸಿ. ವಾರ್ಮರ್ ತಂಪಾದ ಸ್ಲರಿಯ ಕಾರಣವನ್ನು ನಿವಾರಿಸುತ್ತದೆ. ಬಾಕ್ಸ್ ಇನ್ನೂ ಏನು ತಪ್ಪಾಗುತ್ತಿದೆ ಎಂಬುದನ್ನು ಪತ್ತೆಹಚ್ಚಿ ವಿವರಿಸುತ್ತದೆ ಮತ್ತು ಚೇತರಿಕೆಯನ್ನು ಖಚಿತಪಡಿಸುತ್ತದೆ. ಇದು ತಾನಾಗಿಯೇ ಘಟಕವನ್ನು ನಿಯಂತ್ರಿಸುವುದಿಲ್ಲ.',
      model:
        'ಪ್ರಸ್ತಾವಿತ ಮಾದರಿ: ಐಚ್ಛಿಕ ಡೀಲರ್ ಸೇವಾ ಯೋಜನೆಯೊಂದಿಗೆ ರೆಟ್ರೋಫಿಟ್ ಹಾರ್ಡ್‌ವೇರ್. ಭಾಗಗಳ ನಿಜವಾದ ವೆಚ್ಚ ಮತ್ತು ಡೀಲರ್ ಸಂದರ್ಶನಗಳ ನಂತರ ಬೆಲೆ ನಿಗದಿಪಡಿಸಲಾಗುವುದು.',
    },
    limits: {
      heading: 'ಪ್ರಾಮಾಣಿಕ ಮಿತಿಗಳು',
      bullets: [
        'ಒತ್ತಡವು ಪೂರಕ ಸಂಕೇತವಾಗಿದೆ, ಮೀಥೇನ್ ಉತ್ಪಾದನೆಯ ಅಳತೆಯಲ್ಲ.',
        'ಈ ಮಾದರಿಯನ್ನು ಗಾಳಿ ಮತ್ತು ಸಿಮ್ಯುಲೆಂಟ್‌ಗಳ ಮೇಲೆ ಪರೀಕ್ಷಿಸಲಾಗಿದೆ. ನಿಜವಾದ ಘಟಕಗಳಿಗೆ ವಾಟರ್ ಟ್ರ್ಯಾಪ್, ಗ್ಯಾಸ್ ಫಿಲ್ಟರ್ ಮತ್ತು ಡೀಲರ್ ಅಳವಡಿಕೆ ಅಗತ್ಯವಿದೆ.',
        'ಉಷ್ಣಾಂಶ ಮತ್ತು ಒತ್ತಡ ಮಾತ್ರದಿಂದಲೇ ಓವರ್‌ಲೋಡ್ ದೃಢೀಕರಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ, ಆದ್ದರಿಂದ ನಾವು ಒತ್ತಡ ಎಚ್ಚರಿಕೆ ಮತ್ತು ತಂತ್ರಜ್ಞ-ಮಾರ್ಗದರ್ಶಿತ ಪರಿಶೀಲನೆ ನೀಡುತ್ತೇವೆ.',
        'ಮಿತಿಗಳು ಹೊಂದಿಸಬಹುದಾದ ಆರಂಭಿಕ ಮೌಲ್ಯಗಳಾಗಿದ್ದು, ಪ್ರತಿ ಘಟಕಕ್ಕೆ ಕ್ಯಾಲಿಬ್ರೇಟ್ ಮಾಡಬೇಕು.',
      ],
    },
    next: {
      heading: 'ಮುಂದಿನದು, ಇನ್ನೂ ನಿರ್ಮಿಸಿಲ್ಲ',
      body: 'Action ಸ್ಥಿತಿಯಲ್ಲಿ ಮೂರು ದಿನಗಳ ನಂತರ ಡೀಲರ್‌ಗೆ SMS ಎಚ್ಚರಿಕೆ, ಹವಾಮಾನ ಎಚ್ಚರಿಕೆ, ಡೀಲರ್‌ಗಳಿಗೆ ಗ್ರಾಮದ ಅವಲೋಕನ, ಸೌರಶಕ್ತಿ ಚಾಲಿತ ನೋಡ್.',
    },
    footer: {
      line: 'BIOGUARD | MakeForX, Clean Energy, case CE 08 Cold Biogas | ತಂಡ: [ಹೆಸರುಗಳನ್ನು ಸೇರಿಸಿ] | ಸಂಪರ್ಕ: [ತಂಡದ ಇಮೇಲ್ ಸೇರಿಸಿ]',
    },
  },
}
