import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { PluginUpdateReviewNotices } from './plugin-update-review-notices'

const PLUGIN = 'demo-publisher.demo-plugin'
const WINDOW = 1
const OTHER_WINDOW = 2

let dir: string
let held: Record<string, { version: string; reason: 'access' }>
let alive: Set<number>

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'plugin-update-review-notices-'))
  held = { [PLUGIN]: { version: '2.0.0', reason: 'access' } }
  alive = new Set([WINDOW, OTHER_WINDOW])
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

/** A fresh instance over the same folder is what a restart sees. */
function launch(): PluginUpdateReviewNotices {
  return new PluginUpdateReviewNotices({
    pluginsDataDir: dir,
    getHeld: () => held,
    findName: () => 'Demo Plugin',
    isKillListed: () => false,
    isOwnerAlive: (owner) => alive.has(owner)
  })
}

const versions = (notices: { pluginKey: string; version: string }[]): string[] =>
  notices.map(({ pluginKey, version }) => `${pluginKey}@${version}`)

it('a notice whose toast failed to show is offered again, then told exactly once, across restarts', async () => {
  const notices = launch()
  const first = await notices.take(WINDOW)
  expect(versions(first)).toEqual([`${PLUGIN}@2.0.0`])

  // The toast's chunk failed to load: nothing was on screen, so nothing is recorded as told.
  await notices.settle(WINDOW, { shown: false, notices: first })
  await expect(readFile(join(dir, 'plugin-update-review-notified.json'), 'utf8')).rejects.toThrow()

  const retried = await notices.take(WINDOW)
  expect(versions(retried)).toEqual([`${PLUGIN}@2.0.0`])
  await notices.settle(WINDOW, { shown: true, notices: retried })

  expect(await notices.take(WINDOW)).toEqual([])
  expect(await launch().take(WINDOW)).toEqual([])
})

it('a notice taken but never settled before a restart is told on the next launch', async () => {
  expect(versions(await launch().take(WINDOW))).toEqual([`${PLUGIN}@2.0.0`])
  expect(versions(await launch().take(WINDOW))).toEqual([`${PLUGIN}@2.0.0`])
})

it('another open window does not get a notice one window is showing; a closed window gives it up', async () => {
  const notices = launch()
  expect(await notices.take(WINDOW)).toHaveLength(1)
  expect(await notices.take(OTHER_WINDOW)).toEqual([])

  alive.delete(WINDOW)
  expect(versions(await notices.take(OTHER_WINDOW))).toEqual([`${PLUGIN}@2.0.0`])
})

it('the same window is offered its own unsettled notice again, as after a reload', async () => {
  const notices = launch()
  expect(await notices.take(WINDOW)).toHaveLength(1)
  expect(versions(await notices.take(WINDOW))).toEqual([`${PLUGIN}@2.0.0`])
})

it('only the window holding the current offer can settle it', async () => {
  const notices = launch()
  const taken = await notices.take(WINDOW)
  await notices.settle(OTHER_WINDOW, { shown: true, notices: taken })
  expect(await notices.take(OTHER_WINDOW)).toEqual([])
  // Still unsettled, so its own window gets it again.
  expect(await notices.take(WINDOW)).toHaveLength(1)
})

it('settling an older version does not record it over a newer one taken since', async () => {
  const notices = launch()
  const older = await notices.take(WINDOW)
  held = { [PLUGIN]: { version: '3.0.0', reason: 'access' } }
  const newer = await notices.take(WINDOW)
  await notices.settle(WINDOW, { shown: true, notices: older })
  expect(versions(await notices.take(WINDOW))).toEqual([`${PLUGIN}@3.0.0`])
  await notices.settle(WINDOW, { shown: true, notices: newer })
  expect(await launch().take(WINDOW)).toEqual([])
})
