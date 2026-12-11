const minute = 60
const hour = 60 * minute
const day = 24 * hour
const week = 7 * day
const year = 365 * day

const durationUnits = [
  ['year', year],
  ['month', year / 12],
  ['week', week],
  ['day', day],
  ['hour', hour],
  ['minute', minute],
  ['second', 1],
] as const

const durationFormatters = durationUnits.map(([unit, seconds]) => ({
  seconds,
  formatter: new Intl.NumberFormat('pl-PL', { style: 'unit', unit, unitDisplay: 'long' }),
}))

export function describeEstimatedDuration(seconds: number) {
  const duration = durationFormatters.find((unit) => seconds >= unit.seconds)
  const label = !duration
    ? 'Mniej niż sekunda'
    : seconds >= 100 * year
      ? `Co najmniej ${duration.formatter.format(100)}`
      : duration.formatter.format(Math.floor(seconds / duration.seconds))

  if (seconds < 5 * minute) return { label, range: 'under-five-minutes' }
  if (seconds < 6 * hour) return { label, range: 'under-six-hours' }
  if (seconds < week) return { label, range: 'under-one-week' }
  if (seconds < year) return { label, range: 'under-one-year' }
  return { label, range: 'at-least-one-year' }
}
