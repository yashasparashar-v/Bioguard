import type {
  FlameStatus,
  Language,
  RuleEngineEvaluation,
  TemperatureProbe,
} from '../types/bioguard'
import { TRANSLATIONS } from '../i18n/translations'

interface DigesterSceneSvgProps {
  language: Language
  evaluation: RuleEngineEvaluation
  probes: TemperatureProbe[]
  flameStatus: FlameStatus
  gasTankLevelPct?: number
}

export function DigesterSceneSvg({
  language,
  evaluation,
  probes,
  flameStatus,
  gasTankLevelPct = 78,
}: DigesterSceneSvgProps) {
  const t = TRANSLATIONS[language].demo
  const slurryProbe = probes.find((p) => p.id === 'slurry_core') ?? probes[0]
  const ambientProbe = probes.find((p) => p.id === 'ambient_air') ?? probes[2]
  const tempDelta = Number(
    (slurryProbe.valueC - slurryProbe.previousWindowC).toFixed(1),
  )
  const tempArrow = tempDelta <= -0.5 ? ' ↓' : tempDelta >= 0.4 ? ' ↑' : ''

  const isCold = (ambientProbe?.valueC ?? 25) < 18
  const isAction = evaluation.farmerStatus === 'RED'
  const isCheck = evaluation.farmerStatus === 'YELLOW'
  const isNormal = evaluation.farmerStatus === 'GREEN'

  const slurryDotColor = isAction
    ? '#D95B43'
    : isCheck && tempDelta <= -0.5
      ? '#E5A922'
      : '#2E8B63'

  const pressureDotColor =
    evaluation.gasAvailability === 'LOW'
      ? '#D95B43'
      : evaluation.gasAvailability === 'STOVE_USE'
        ? '#E5A922'
        : '#2E8B63'

  const pressureLabel =
    evaluation.gasAvailability === 'LOW'
      ? t.sceneLabels.pressureLow
      : evaluation.gasAvailability === 'STOVE_USE'
        ? t.sceneLabels.pressureStoveUse
        : t.sceneLabels.pressureStable

  const isKn = language === 'kn'

  const clampedGasPct = Math.max(0, Math.min(100, Math.round(gasTankLevelPct)))
  const burnerMinutes = Math.round(clampedGasPct * 0.9)
  const tankFillColor =
    clampedGasPct < 20
      ? '#C94A4A'
      : clampedGasPct < 40 || clampedGasPct > 90
        ? '#D9822B'
        : '#2E7D5B'
  const tankTrackHeight = 52
  const tankFillHeight = Number(
    ((clampedGasPct / 100) * tankTrackHeight).toFixed(1),
  )
  const tankFillY = Number((114 + (tankTrackHeight - tankFillHeight)).toFixed(1))

  const legendItems = [
    { color: '#1F6E58', label: t.legend.natural },
    { color: '#3B74B8', label: t.legend.farmer },
    { color: '#C9953B', label: t.legend.bioguard },
    { color: '#53B883', label: t.legend.helps },
    { color: '#E07A5F', label: t.legend.hurts },
  ]

  return (
    <div>
      <div className="overflow-hidden rounded-2xl border border-[#DDE2DA] bg-[#DCE3DE]">
        <svg
          viewBox="0 0 860 440"
          className="block h-auto w-full select-none"
          role="img"
          aria-label="Interactive cross-section of household biogas digester, solar water warmer, stove flame, and BIOGUARD node"
        >
          <defs>
            <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isCold ? '#8EA3AD' : '#9EB8C2'} />
              <stop offset="65%" stopColor="#C7D2D2" />
              <stop offset="100%" stopColor="#DCE2DC" />
            </linearGradient>
          </defs>

          {/* Sky */}
          <rect x="0" y="0" width="860" height="175" fill="url(#skyGrad)" />

          {/* Sun (softer in cold weather) */}
          <circle
            cx="790"
            cy="52"
            r="26"
            fill={isCold ? '#E2DEC4' : '#F2DC88'}
            opacity={isCold ? '0.65' : '0.9'}
          />

          {/* Snowflakes when cold */}
          {isCold && (
            <g fill="#FFFFFF" opacity="0.88" fontSize="22" fontWeight="600">
              <text x="642" y="48">
                ❄
              </text>
              <text x="674" y="44">
                ❄
              </text>
              <text x="706" y="48">
                ❄
              </text>
            </g>
          )}

          {/* Left Shed + Solar Water Warmer */}
          <g>
            <rect x="78" y="106" width="126" height="68" fill="#B85A3F" />
            <polygon points="72,106 141,68 210,106" fill="#463226" />
            {/* Solar warmer coils on roof */}
            <line
              x1="108"
              y1="88"
              x2="174"
              y2="88"
              stroke="#1C2420"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <line
              x1="100"
              y1="96"
              x2="182"
              y2="96"
              stroke="#1C2420"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>

          {/* Right Kitchen House + Stove Flame */}
          <g>
            <rect x="562" y="106" width="176" height="68" fill="#DFDBCE" />
            <polygon points="552,106 650,66 748,106" fill="#9A7254" />
            {/* Stove opening */}
            <rect x="615" y="142" width="70" height="32" rx="3" fill="#2A2F2C" />
            {/* Flame inside stove */}
            {flameStatus === 'Good' ? (
              <g>
                <path
                  d="M650 152 C656 160, 655 167, 650 167 C645 167, 644 160, 650 152 Z"
                  fill="#F2A93B"
                />
                <path
                  d="M650 157 C653 162, 652 166, 650 166 C648 166, 647 162, 650 157 Z"
                  fill="#FFF2B2"
                />
              </g>
            ) : (
              <path
                d="M650 159 C653 163, 652 166, 650 166 C648 166, 647 163, 650 159 Z"
                fill="#E28738"
              />
            )}
          </g>

          {/* Ground Grass Line */}
          <rect x="0" y="172" width="860" height="8" fill="#3B8E4A" />

          {/* Underground Soil */}
          <rect x="0" y="180" width="860" height="260" fill="#8C6236" />

          {/* Inlet Feeding Pipe + Blue Mixing Barrel */}
          <g>
            <rect x="234" y="164" width="60" height="8" fill="#5D3E24" />
            <rect x="256" y="172" width="14" height="44" fill="#5D3E24" />
            <rect x="330" y="146" width="24" height="28" rx="3" fill="#2E86C1" />
          </g>

          {/* Gas Pipe from Digester Dome to Kitchen */}
          <path
            d="M416 206 L416 196 L588 196 L588 174 L636 174"
            fill="none"
            stroke="#EB988A"
            strokeWidth="7"
            strokeLinejoin="round"
          />

          {/* Inline Gas Storage Tank along gas pipe */}
          <g>
            <line
              x1="482"
              y1="172"
              x2="482"
              y2="196"
              stroke="#EB988A"
              strokeWidth="7"
            />
            <rect
              x="462"
              y="108"
              width="40"
              height="64"
              rx="10"
              fill="#24343D"
              stroke="#1A252C"
              strokeWidth="2"
            />
            <rect
              x="467"
              y="114"
              width="30"
              height="52"
              rx="6"
              fill="#1B272E"
            />
            {tankFillHeight > 0 && (
              <rect
                x="467"
                y={tankFillY}
                width="30"
                height={tankFillHeight}
                rx="6"
                fill={tankFillColor}
                className="transition-all duration-500"
              />
            )}
            <line
              x1="471"
              y1="127"
              x2="493"
              y2="127"
              stroke="#FFFFFF"
              strokeOpacity="0.24"
              strokeWidth="1"
            />
            <line
              x1="471"
              y1="140"
              x2="493"
              y2="140"
              stroke="#FFFFFF"
              strokeOpacity="0.24"
              strokeWidth="1"
            />
            <line
              x1="471"
              y1="153"
              x2="493"
              y2="153"
              stroke="#FFFFFF"
              strokeOpacity="0.24"
              strokeWidth="1"
            />
          </g>

          {/* Gas tank level pill */}
          <g transform={isKn ? 'translate(376, 68)' : 'translate(388, 68)'}>
            <rect
              width={isKn ? 208 : 188}
              height="28"
              rx="12"
              fill="#F5F7F4"
              stroke="#D8DFD6"
            />
            <circle cx="15" cy="14" r="5" fill={tankFillColor} />
            <text
              x="27"
              y="18.5"
              fontSize="12.5"
              fontWeight="600"
              fill="#18201B"
            >
              {isKn
                ? `ಗ್ಯಾಸ್ ಟ್ಯಾಂಕ್: ${clampedGasPct}% (~${burnerMinutes}m)`
                : `Gas tank: ${clampedGasPct}% (~${burnerMinutes}m)`}
            </text>
          </g>

          {/* Dome Cap */}
          <path
            d="M320 212 Q376 186 432 212 Z"
            fill="#D4DCDA"
            stroke="#2D3E44"
            strokeWidth="2.5"
          />

          {/* Digester Tank */}
          <rect
            x="192"
            y="210"
            width="366"
            height="146"
            rx="34"
            fill="#324A54"
            stroke="#223239"
            strokeWidth="5"
          />

          {/* BIOGUARD Connector & Hardware Box */}
          <line
            x1="558"
            y1="278"
            x2="582"
            y2="278"
            stroke="#2E8B63"
            strokeWidth="3"
          />
          <rect
            x="582"
            y="240"
            width="58"
            height="92"
            rx="12"
            fill="#242C29"
            stroke="#151A18"
            strokeWidth="2"
          />
          {/* 3 Traffic LEDs on BIOGUARD Box */}
          <circle
            cx="611"
            cy="260"
            r="9.5"
            fill={isNormal ? '#36A171' : '#323E39'}
          />
          <circle
            cx="611"
            cy="286"
            r="9.5"
            fill={isCheck ? '#E5A922' : '#323E39'}
          />
          <circle
            cx="611"
            cy="312"
            r="9.5"
            fill={isAction ? '#D95B43' : '#323E39'}
          />

          {/* Dashed Abandoned Plants Box */}
          <rect
            x="726"
            y="296"
            width="76"
            height="56"
            rx="10"
            fill="#6C553D"
            fillOpacity="0.65"
            stroke="#463829"
            strokeWidth="2"
            strokeDasharray="6 4"
          />
          <text
            x="764"
            y="333"
            textAnchor="middle"
            fontSize="24"
            fontWeight="700"
            fill="#C96B59"
          >
            ✕
          </text>

          {/* Dashed Influence Lines */}
          <line
            x1="120"
            y1="38"
            x2="345"
            y2="258"
            stroke="#EA8F7F"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <line
            x1="650"
            y1="44"
            x2="345"
            y2="292"
            stroke="#EA8F7F"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <line
            x1="650"
            y1="44"
            x2="650"
            y2="145"
            stroke="#EA8F7F"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <line
            x1="764"
            y1="196"
            x2="764"
            y2="294"
            stroke="#EA8F7F"
            strokeWidth="2"
            strokeDasharray="6 6"
          />

          {/* Floating Pill Badges */}
          {/* Cold weather */}
          <g transform="translate(52, 22)">
            <rect
              width={isKn ? 156 : 146}
              height="30"
              rx="15"
              fill="#F5F7F4"
              stroke="#D8DFD6"
            />
            <circle cx="16" cy="15" r="5" fill="#1F6E58" />
            <text
              x="29"
              y="19.5"
              fontSize="13"
              fontWeight="600"
              fill="#18201B"
            >
              {t.sceneLabels.coldWeather}
            </text>
          </g>

          {/* Solar-warmed water */}
          <g transform="translate(52, 60)">
            <rect
              width={isKn ? 196 : 190}
              height="30"
              rx="15"
              fill="#F5F7F4"
              stroke="#D8DFD6"
            />
            <circle cx="16" cy="15" r="5" fill="#3B74B8" />
            <text
              x="29"
              y="19.5"
              fontSize="13"
              fontWeight="600"
              fill="#18201B"
            >
              {t.sceneLabels.solarWater}
            </text>
          </g>

          {/* Feeding */}
          <g transform="translate(242, 132)">
            <rect
              width={isKn ? 142 : 104}
              height="30"
              rx="15"
              fill="#F5F7F4"
              stroke="#D8DFD6"
            />
            <circle cx="16" cy="15" r="5" fill="#3B74B8" />
            <text
              x="29"
              y="19.5"
              fontSize="13"
              fontWeight="600"
              fill="#18201B"
            >
              {t.sceneLabels.feeding}
            </text>
          </g>

          {/* Slurry Temp inside Tank */}
          <g transform="translate(216, 236)">
            <rect width="194" height="32" rx="16" fill="#F5F7F4" />
            <circle cx="17" cy="16" r="5.5" fill={slurryDotColor} />
            <text
              x="30"
              y="20.5"
              fontSize="13.5"
              fontWeight="600"
              fill="#18201B"
            >
              {t.sceneLabels.slurry} {slurryProbe.valueC.toFixed(1)} °C{tempArrow}
            </text>
          </g>

          {/* Pressure inside Tank */}
          <g transform="translate(216, 280)">
            <rect width="194" height="32" rx="16" fill="#F5F7F4" />
            <circle cx="17" cy="16" r="5.5" fill={pressureDotColor} />
            <text
              x="30"
              y="20.5"
              fontSize="13.5"
              fontWeight="600"
              fill="#18201B"
            >
              {pressureLabel}
            </text>
          </g>

          {/* Stove flame pill */}
          <g transform="translate(598, 28)">
            <rect
              width={isKn ? 146 : 138}
              height="30"
              rx="15"
              fill="#F5F7F4"
              stroke="#D8DFD6"
            />
            <circle cx="16" cy="15" r="5" fill="#1F6E58" />
            <text
              x="29"
              y="19.5"
              fontSize="13"
              fontWeight="600"
              fill="#18201B"
            >
              {t.sceneLabels.stoveFlame}
            </text>
          </g>

          {/* LPG and firewood */}
          <g transform={isKn ? 'translate(636, 184)' : 'translate(658, 184)'}>
            <rect
              width={isKn ? 204 : 162}
              height="30"
              rx="15"
              fill="#F5F7F4"
              stroke="#D8DFD6"
            />
            <circle cx="16" cy="15" r="5" fill="#3B74B8" />
            <text
              x="29"
              y="19.5"
              fontSize="13"
              fontWeight="600"
              fill="#18201B"
            >
              {t.sceneLabels.lpgFirewood}
            </text>
          </g>

          {/* BIOGUARD node */}
          <g transform="translate(558, 344)">
            <rect
              width={isKn ? 176 : 158}
              height="30"
              rx="15"
              fill="#F5F7F4"
              stroke="#D8DFD6"
            />
            <circle cx="16" cy="15" r="5" fill="#C9953B" />
            <text
              x="29"
              y="19.5"
              fontSize="13"
              fontWeight="600"
              fill="#18201B"
            >
              {t.sceneLabels.bioguardNode}
            </text>
          </g>

          {/* Abandoned plants */}
          <g transform={isKn ? 'translate(632, 386)' : 'translate(662, 386)'}>
            <rect
              width={isKn ? 212 : 178}
              height="30"
              rx="15"
              fill="#F5F7F4"
              stroke="#D8DFD6"
            />
            <circle
              cx="16"
              cy="15"
              r="5"
              fill={isAction ? '#D95B43' : '#53B883'}
            />
            <text
              x="29"
              y="19.5"
              fontSize="13"
              fontWeight="600"
              fill="#18201B"
            >
              {t.sceneLabels.abandonedPlants}
            </text>
          </g>
        </svg>
      </div>

      {/* Legend directly beneath scene */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#5C665E]">
        {legendItems.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: item.color }}
              aria-hidden="true"
            />
            <span>{item.label}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
