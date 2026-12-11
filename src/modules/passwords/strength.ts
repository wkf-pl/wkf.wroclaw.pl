import { ZxcvbnFactory } from '@zxcvbn-ts/core'
import * as common from '@zxcvbn-ts/language-common'
import * as english from '@zxcvbn-ts/language-en'
import * as polish from '@zxcvbn-ts/language-pl'

import { maximumPasswordLength, normalizePassword } from './rules'

const zxcvbn = new ZxcvbnFactory({
  dictionary: { ...common.dictionary, ...english.dictionary, ...polish.dictionary },
  graphs: common.adjacencyGraphs,
  maxLength: maximumPasswordLength * 2,
  translations: polish.translations,
})

export function assessPassword(password: string, displayName?: string | null) {
  const userInputs = ['Wrocławski Klub Fantastyki', 'WKF', 'wrocław', 'wroclaw', 'gmail.com']
  if (displayName) userInputs.push(displayName)

  const result = zxcvbn.check(normalizePassword(password), userInputs)

  return {
    score: result.score,
    patterns: [...new Set(result.sequence.map(({ pattern }) => pattern))],
    suggestions: result.feedback.suggestions,
    warning: result.feedback.warning,
    times: {
      onlineLimited: result.crackTimes.onlineThrottlingXPerHour.seconds,
      onlineUnlimited: result.crackTimes.onlineNoThrottlingXPerSecond.seconds,
      offlineSlow: result.crackTimes.offlineSlowHashingXPerSecond.seconds,
      offlineFast: result.crackTimes.offlineFastHashingXPerSecond.seconds,
    },
  }
}
