// @vitest-environment happy-dom

import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type {
  PluginUpdateReviewNotice,
  PluginUpdateReviewSettlement
} from '../../../../../shared/plugins/catalog/plugin-update-policy'
import {
  announcePluginUpdateReviews,
  usePluginUpdateReviewNoticesStore
} from '@/store/plugins/updates/plugin-update-review-toast'

const custom = vi.fn((_render: unknown, _options: unknown) => 'plugin-update-review')
const dismissToast = vi.fn()
vi.mock('sonner', () => ({ toast: { custom, dismiss: dismissToast } }))

// Stands in for the window refusing the recovery reload (for example, unsaved work vetoed it).
const requestReload = vi.fn(async () => 'unload-vetoed' as const)
vi.mock('@/app-shell/startup/lazy-chunk-recovery-reload', () => ({
  requestLazyChunkRecoveryReload: requestReload
}))

let chunkBroken = true
vi.mock('../review/PluginUpdateReviewToast', () => ({
  get PluginUpdateReviewToast() {
    if (chunkBroken) {
      throw new TypeError('Failed to fetch dynamically imported module: PluginUpdateReviewToast.js')
    }
    return function PluginUpdateReviewToast(): null {
      return null
    }
  }
}))

const { PluginUpdateReviewHost } = await import('./PluginUpdateReviewHost')

const notice: PluginUpdateReviewNotice = {
  pluginKey: 'demo-publisher.demo-plugin',
  name: 'Demo Plugin',
  publisher: 'demo-publisher',
  version: '2.0.0',
  reason: 'access'
}
const settle = vi.fn(async (_settled: PluginUpdateReviewSettlement) => undefined)

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  window.api = {
    updater: { getVersion: async () => '1.0.0' },
    plugins: { settleUpdateReviewNotices: settle }
  } as unknown as Window['api']
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  usePluginUpdateReviewNoticesStore.setState({ notices: [] })
})

const settlements = (): { shown: boolean; versions: string[] }[] =>
  settle.mock.calls.map(([{ shown, notices }]) => ({
    shown,
    versions: notices.map(({ pluginKey, version }) => `${pluginKey}@${version}`)
  }))

it('hands a notice back when its toast fails to load, then shows and settles it once when offered again', async () => {
  render(<PluginUpdateReviewHost />)

  act(() => announcePluginUpdateReviews([notice]))
  await vi.waitFor(() => expect(settle).toHaveBeenCalledTimes(1), { timeout: 5_000 })
  // Retries ran out and the reload was refused: nothing reached the screen, so main is told so.
  expect(requestReload).toHaveBeenCalledTimes(1)
  expect(custom).not.toHaveBeenCalled()
  expect(settlements()).toEqual([{ shown: false, versions: [`${notice.pluginKey}@2.0.0`] }])
  expect(usePluginUpdateReviewNoticesStore.getState().notices).toEqual([])

  // Main offers it again on its next take, and the chunk now loads.
  chunkBroken = false
  act(() => announcePluginUpdateReviews([notice]))
  await vi.waitFor(() => expect(custom).toHaveBeenCalledTimes(1))
  await vi.waitFor(() => expect(settle).toHaveBeenCalledTimes(2))
  expect(settlements()[1]).toEqual({ shown: true, versions: [`${notice.pluginKey}@2.0.0`] })
})
