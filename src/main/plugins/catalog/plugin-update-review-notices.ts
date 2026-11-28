import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import { splitQualifiedPluginKey } from '../../../shared/plugins/catalog/plugin-marketplace'
import type {
  PluginUpdateHold,
  PluginUpdateReviewNotice,
  PluginUpdateReviewSettlement
} from '../../../shared/plugins/catalog/plugin-update-policy'
import { writePluginFileAtomically } from '../installation/plugin-atomic-file-write'

const notifiedSchema = lazyZodSchema(() => z.record(z.string().max(256), z.string().max(256)))

type PluginUpdateReviewNoticesOptions = {
  pluginsDataDir: string
  /** The auto-updater's current holds; re-read on every take so a resolved hold is never told. */
  getHeld: () => Readonly<Record<string, PluginUpdateHold>>
  /** Installed name for the toast; null drops the notice (plugin gone since the pass). */
  findName: (pluginKey: string) => string | null
  isKillListed: (pluginKey: string) => boolean
  /** Whether the window that took a notice can still show it; a closed one's notices go to others. */
  isOwnerAlive: (owner: number) => boolean
}

/** Which version a window took and has not yet said whether it showed. */
type Offer = { version: string; owner: number }

/**
 * Tells the user once per plugin version that an automatic update is waiting for their review.
 * Why persisted: a restart or reopened window must not repeat a version already told; a newer
 * version is told again. Why taken by the renderer: a pass can finish while no window is open.
 * Why told only once shown: a window whose toast fails to load must not use up the one telling.
 */
export class PluginUpdateReviewNotices {
  private readonly filePath: string
  private notified: Record<string, string> | null = null
  // Why in memory only: an offer lost to a crash or quit is told again on the next launch.
  private readonly offered = new Map<string, Offer>()
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private readonly options: PluginUpdateReviewNoticesOptions) {
    this.filePath = join(options.pluginsDataDir, 'plugin-update-review-notified.json')
  }

  /**
   * Holds not yet told and not offered to another open window. The same window is offered its own
   * unsettled ones again, since after a reload it no longer has them.
   */
  take(owner: number): Promise<PluginUpdateReviewNotice[]> {
    return this.serialize(() => this.takeNow(owner))
  }

  /**
   * The window says what became of notices it took: shown records them as told; otherwise they are
   * offered again on the next take. Only that window's current offers count.
   */
  settle(owner: number, settled: PluginUpdateReviewSettlement): Promise<void> {
    return this.serialize(() => this.settleNow(owner, settled))
  }

  private serialize<T>(run: () => Promise<T>): Promise<T> {
    const next = this.queue.then(run)
    this.queue = next.catch(() => undefined)
    return next
  }

  private async takeNow(owner: number): Promise<PluginUpdateReviewNotice[]> {
    const notified = await this.read()
    const notices: PluginUpdateReviewNotice[] = []
    for (const [pluginKey, hold] of Object.entries(this.options.getHeld())) {
      if (notified[pluginKey] === hold.version || this.options.isKillListed(pluginKey)) {
        continue
      }
      const offer = this.offered.get(pluginKey)
      if (
        offer?.version === hold.version &&
        offer.owner !== owner &&
        this.options.isOwnerAlive(offer.owner)
      ) {
        continue
      }
      const publisher = splitQualifiedPluginKey(pluginKey)?.publisher
      const name = this.options.findName(pluginKey)
      if (!publisher || !name) {
        continue
      }
      notices.push({ ...hold, pluginKey, name, publisher })
      this.offered.set(pluginKey, { version: hold.version, owner })
    }
    return notices
  }

  private async settleNow(owner: number, settled: PluginUpdateReviewSettlement): Promise<void> {
    const notified = await this.read()
    const told: Record<string, string> = {}
    for (const { pluginKey, version } of settled.notices) {
      const offer = this.offered.get(pluginKey)
      if (offer?.version !== version || offer.owner !== owner) {
        continue
      }
      this.offered.delete(pluginKey)
      if (settled.shown) {
        told[pluginKey] = version
      }
    }
    if (Object.keys(told).length === 0) {
      return
    }
    const next = { ...notified, ...told }
    this.notified = next
    try {
      await mkdir(dirname(this.filePath), { recursive: true })
      await writePluginFileAtomically(this.filePath, `${JSON.stringify(next, null, 2)}\n`)
    } catch (error) {
      // Why still recorded: the cache keeps this session quiet; at worst a restart tells once more.
      console.warn('[plugins] failed to record update review notices:', error)
    }
  }

  private async read(): Promise<Record<string, string>> {
    if (!this.notified) {
      const raw = await readFile(this.filePath, 'utf8').catch(() => null)
      const parsed = raw ? notifiedSchema.safeParse(safeJson(raw)) : null
      // Why reset on damage: a lost record only repeats a notice, it never hides one.
      this.notified = parsed?.success ? parsed.data : {}
    }
    return this.notified
  }
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}
