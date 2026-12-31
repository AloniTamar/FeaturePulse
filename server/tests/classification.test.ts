import { determineReason, confidenceOf, explain, type Evidence } from '../src/services/classification'

const thresholds = { minUsers: 100, reachPct: 1, usePct: 1 }
const base: Evidence = { windowDays: 30, observedDays: 30, activeUsers: 1000, viewers: 500, users: 0, stoppedUsers: 0 }
const reason = (e: Partial<Evidence>, essential = false) => determineReason({ ...base, ...e }, thresholds, essential)

describe('determineReason', () => {
  test('many people saw it and nobody used it: seen_ignored', () => {
    expect(reason({})).toBe('seen_ignored')
  })

  test('fewer than 1% of the people who saw it used it: still seen_ignored', () => {
    expect(reason({ users: 4 })).toBe('seen_ignored')
    expect(reason({ users: 5 })).toBe('in_use')
  })

  test('almost nobody got to it: not_reached', () => {
    expect(reason({ viewers: 9 })).toBe('not_reached')
    expect(reason({ viewers: 0 })).toBe('not_reached')
  })

  test('most of its users stopped while staying in the app: abandoned', () => {
    expect(reason({ viewers: 500, users: 5, stoppedUsers: 60 })).toBe('abandoned')
    expect(reason({ viewers: 0, users: 0, stoppedUsers: 60 })).toBe('abandoned')
  })

  test('a feature people try once is not abandoned while new people keep using it', () => {
    expect(reason({ viewers: 200, users: 150, stoppedUsers: 700 })).toBe('in_use')
  })

  test('a handful of people who stopped is not enough to call it abandoned', () => {
    expect(reason({ viewers: 500, users: 0, stoppedUsers: 9 })).toBe('seen_ignored')
  })

  test('not_enough_data until the full window has passed', () => {
    expect(reason({ observedDays: 29 })).toBe('not_enough_data')
  })

  test('not_enough_data when too few people use the app', () => {
    expect(reason({ activeUsers: 99, viewers: 99 })).toBe('not_enough_data')
  })

  test('not_enough_data when it was reached, but by too few people to say it is ignored', () => {
    expect(reason({ viewers: 99, users: 0 })).toBe('not_enough_data')
  })

  test('a few viewers who do use it are enough to say it is in use', () => {
    expect(reason({ viewers: 20, users: 10 })).toBe('in_use')
  })

  test('the team decides what is essential, whatever the numbers say', () => {
    expect(reason({}, true)).toBe('essential')
    expect(reason({ observedDays: 0 }, true)).toBe('essential')
  })
})

describe('confidenceOf', () => {
  const now = new Date('2026-07-01T00:00:00Z')
  const facts = { stableId: true, liveSince: new Date('2026-01-01'), lastRegistered: now }

  test('is high only when ten times the required people back it', () => {
    expect(confidenceOf('seen_ignored', { ...base, viewers: 1000 }, thresholds, facts, now)).toBe('high')
    expect(confidenceOf('seen_ignored', { ...base, viewers: 999 }, thresholds, facts, now)).toBe('medium')
    expect(confidenceOf('not_reached', { ...base, activeUsers: 1000 }, thresholds, facts, now)).toBe('high')
    expect(confidenceOf('not_reached', { ...base, activeUsers: 999 }, thresholds, facts, now)).toBe('medium')
  })

  test('is low when the numbers may be about something else', () => {
    const e = { ...base, viewers: 5000, activeUsers: 5000 }
    expect(confidenceOf('seen_ignored', e, thresholds, { ...facts, stableId: false }, now)).toBe('low')
    expect(confidenceOf('not_reached', e, thresholds, { ...facts, liveSince: null }, now)).toBe('low')
    expect(confidenceOf('not_reached', e, thresholds, { ...facts, lastRegistered: new Date('2026-05-01') }, now)).toBe('low')
  })
})

describe('explain', () => {
  const now = new Date('2026-07-01T00:00:00Z')
  const facts = { stableId: true, liveSince: new Date('2026-01-01'), lastRegistered: now }

  test('says why in people and days', () => {
    expect(explain('seen_ignored', { ...base, viewers: 1240, users: 3 }, thresholds, facts, now).summary)
      .toBe('1,240 people saw it in the last 30 days and 3 used it.')
    expect(explain('not_reached', { ...base, viewers: 1 }, thresholds, facts, now).summary)
      .toBe('1 of 1,000 active people saw it in the last 30 days.')
    expect(explain('abandoned', { ...base, users: 2, stoppedUsers: 60 }, thresholds, facts, now).summary)
      .toBe('60 people who still use the app used it before, but not in the last 30 days. 2 used it in that time.')
  })

  test('says what is missing when there is not enough data', () => {
    expect(explain('not_enough_data', { ...base, observedDays: 12 }, thresholds, facts, now).summary).toBe('Watched for 12 of 30 days.')
    expect(explain('not_enough_data', { ...base, activeUsers: 40 }, thresholds, facts, now).summary)
      .toBe('40 people used the app in the last 30 days. At least 100 are needed.')
    expect(explain('not_enough_data', { ...base, viewers: 40 }, thresholds, facts, now).summary)
      .toBe('40 people saw it in the last 30 days. At least 100 are needed to say it is ignored.')
  })

  test('lists what to check first', () => {
    expect(explain('not_reached', base, thresholds, { stableId: false, liveSince: null, lastRegistered: now }, now).warnings).toHaveLength(2)
    expect(explain('not_reached', base, thresholds, { ...facts, lastRegistered: new Date('2026-05-01') }, now).warnings).toHaveLength(1)
  })
})
