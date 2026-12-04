import type { FarmerStatus } from '../types/bioguard'

export const TELEGRAM_SEND_MESSAGE_URL =
  'https://api.telegram.org/bot9284828672:AAFmZEyTasCkVaVZeIXyN06tkPUX1NBaYx4/sendMessage'
export const DEFAULT_TELEGRAM_CHAT_ID = '1658937713'
export const TELEGRAM_CHAT_ID_STORAGE_KEY = 'bioguard_telegram_chat_id'
export const LAST_ORANGE_ALERT_STORAGE_KEY = 'bioguard_auto_orange_ts_v2'
export const LAST_RED_ALERT_STORAGE_KEY = 'bioguard_auto_red_ts_v2'
export const ORANGE_ALERT_COOLDOWN_MS = 9_000_000 // 2.5 hours
export const RED_ALERT_COOLDOWN_MS = 9_000_000 // 2.5 hours

export const TELEGRAM_TEMP_DROP_ALERT_TEXT =
  'Alert: Biogas temperature has dropped.\nಎಚ್ಚರಿಕೆ: ಬಯೋಗ್ಯಾಸ್ ತಾಪಮಾನ ಕಡಿಮೆಯಾಗಿದೆ.'

export const TELEGRAM_HOT_AIR_PUMP_ACTION_TEXT =
  'Action taken: Turned on the hot-air blow pump to warm the digester.\nಕ್ರಮ ಕೈಗೊಳ್ಳಲಾಗಿದೆ: ತಾಪಮಾನ ಸರಿಪಡಿಸಲು ಬಿಸಿ ಗಾಳಿಯ ಪಂಪ್ ಚಾಲನೆ ಮಾಡಲಾಗಿದೆ.'

export const TELEGRAM_CRITICAL_FAULT_ALERT_TEXT =
  'Critical Alert: Biogas plant fault detected.\nಗಂಭೀರ ಎಚ್ಚರಿಕೆ: ಬಯೋಗ್ಯಾಸ್ ಘಟಕದಲ್ಲಿ ದೋಷ ಕಂಡುಬಂದಿದೆ.'

export const TELEGRAM_TECHNICIAN_ESCALATION_TEXT =
  'Action taken: Escalated to a technician for immediate inspection.\nಕ್ರಮ ಕೈಗೊಳ್ಳಲಾಗಿದೆ: ತಕ್ಷಣದ ಪರಿಶೀಲನೆಗಾಗಿ ತಂತ್ರಜ್ಞರಿಗೆ ಮಾಹಿತಿ ನೀಡಲಾಗಿದೆ.'

export const TELEGRAM_FOLLOWUP_DELAY_MS = 3000

export interface TelegramAnalysisPayload {
  farmerStatus?: FarmerStatus
  slurryTempC?: number
  mqRawAdc?: number
  gasTankLevelPct?: number
  diagnosis?: string
  recommendedAction?: string
  anomalies?: string[]
  source?: 'hardware' | 'simulator'
  timestamp?: string
  isTest?: boolean
}

export interface TelegramSendResult {
  ok: boolean
  error?: string
}

export function getTelegramChatId(): string {
  if (typeof window !== 'undefined' && window.localStorage) {
    const custom = window.localStorage.getItem(TELEGRAM_CHAT_ID_STORAGE_KEY)
    if (custom && custom.trim()) {
      return custom.trim()
    }
  }
  return DEFAULT_TELEGRAM_CHAT_ID
}

async function postTelegramText(text: string): Promise<TelegramSendResult> {
  if (typeof fetch === 'undefined') {
    return { ok: false, error: 'Fetch API unavailable' }
  }

  const chatId = getTelegramChatId()

  try {
    const res = await fetch(TELEGRAM_SEND_MESSAGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
      }),
    })

    if (!res.ok) {
      let detail = `HTTP ${res.status}`
      try {
        const errJson = (await res.json()) as { description?: string }
        if (errJson?.description) detail = errJson.description
      } catch {
        // Ignore JSON parse errors on error responses
      }
      console.log('[BIOGUARD Telegram] API error response:', res.status, detail)
      return { ok: false, error: detail }
    }

    const data = (await res.json()) as { ok?: boolean; description?: string }
    console.log('[BIOGUARD Telegram] API response:', data)
    if (data && data.ok === false) {
      return { ok: false, error: data.description || 'Telegram API error' }
    }

    return { ok: true }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network error'
    console.log('[BIOGUARD Telegram] Network error:', message)
    return {
      ok: false,
      error: message,
    }
  }
}

export async function sendTelegramAnalysis(
  payload?: TelegramAnalysisPayload,
): Promise<TelegramSendResult> {
  const isRedCritical = payload?.farmerStatus === 'RED' && !payload?.isTest
  const firstText = isRedCritical
    ? TELEGRAM_CRITICAL_FAULT_ALERT_TEXT
    : TELEGRAM_TEMP_DROP_ALERT_TEXT
  const secondText = isRedCritical
    ? TELEGRAM_TECHNICIAN_ESCALATION_TEXT
    : TELEGRAM_HOT_AIR_PUMP_ACTION_TEXT

  const firstResult = await postTelegramText(firstText)
  if (!firstResult.ok) {
    return firstResult
  }

  globalThis.setTimeout(() => {
    void postTelegramText(secondText)
  }, TELEGRAM_FOLLOWUP_DELAY_MS)

  return firstResult
}
