import { startCronJobs } from '../src/cron/nightly'

const HOUR = 3_600_000

beforeEach(() => { jest.useFakeTimers({ now: new Date('2026-03-10T23:00:00Z') }) })
afterEach(() => { jest.useRealTimers(); delete process.env.RUN_NIGHTLY_CHECK })

test('checks features at 02:00 UTC every night when the server schedules itself', async () => {
  process.env.RUN_NIGHTLY_CHECK = 'true'
  const check = jest.fn().mockResolvedValue([])
  startCronJobs(check)

  await jest.advanceTimersByTimeAsync(3 * HOUR - 1000)
  expect(check).toHaveBeenCalledTimes(0)
  await jest.advanceTimersByTimeAsync(1000)
  expect(check).toHaveBeenCalledTimes(1)
  await jest.advanceTimersByTimeAsync(24 * HOUR)
  expect(check).toHaveBeenCalledTimes(2)
})

test('runs again the next night after a failure', async () => {
  process.env.RUN_NIGHTLY_CHECK = 'true'
  const check = jest.fn().mockRejectedValueOnce(new Error('database is down')).mockResolvedValue([])
  startCronJobs(check)

  await jest.advanceTimersByTimeAsync(27 * HOUR)
  expect(check).toHaveBeenCalledTimes(2)
})

test('leaves the schedule to an outside trigger by default', async () => {
  const check = jest.fn().mockResolvedValue([])
  startCronJobs(check)
  await jest.advanceTimersByTimeAsync(48 * HOUR)
  expect(check).not.toHaveBeenCalled()
})
