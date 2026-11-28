import { useState } from 'react'
import type React from 'react'
import type { AppState } from '@/store/types'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { useTranslate } from '@/i18n/use-translate'
import type { AgentCliUpdateGroup } from '../updates/AgentCliUpdateList'
import { EMPTY_RESUME_HOST, summarizeAttention, type ResumeHostSummary } from './attention-summary'
import {
  agentCliUpdatesNotice,
  appUpdateNotice,
  serverUpdatesNotice,
  skillUpdateNotice,
  type AttentionUpdateNotice
} from './attention-update-notices'
import type { AttentionHostRow, AttentionPopoverActions } from './StatusBarAttentionPopover'
import { StatusBarAttentionPillView } from './StatusBarAttentionPill'

// Invented computers and agents only.
const host = (
  key: string,
  name: string | null,
  summary: Partial<ResumeHostSummary>
): AttentionHostRow => ({
  key,
  name,
  summary: { ...EMPTY_RESUME_HOST, ...summary }
})
const ids = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${prefix}${i}`)

const CLI_GROUPS: AgentCliUpdateGroup[] = [
  {
    hostKey: '',
    label: null,
    rows: [
      {
        hostKey: '',
        agent: 'claude',
        update: {
          agent: 'claude',
          installedVersion: '2.1.250',
          latestVersion: '2.1.327',
          command: 'claude update',
          runnable: true
        },
        run: null
      }
    ]
  }
]

type Scenario = {
  hosts: AttentionHostRow[]
  updates: 'all' | 'none' | 'cli'
}

const READY: AppState['updateStatus'] = { state: 'downloaded', version: '1.5.0' }

// Read back from the page as window.__attentionLog during the interaction check.
const actionLog: string[] = []
Reflect.set(window, '__attentionLog', actionLog)

function log(entry: string): void {
  actionLog.push(entry)
  console.info(`[attention-fixture] ${entry}`)
}

function Bar({ hosts, updates }: Scenario): React.JSX.Element | null {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const cliGroups = updates === 'none' ? [] : CLI_GROUPS
  const notices: AttentionUpdateNotice[] =
    updates === 'all'
      ? [
          appUpdateNotice(READY, t),
          agentCliUpdatesNotice(
            cliGroups.flatMap((group) => group.rows),
            t
          ),
          serverUpdatesNotice(
            [{ phase: 'updated' }, { phase: 'downloading' }, { phase: 'queued' }],
            true,
            t
          ),
          skillUpdateNotice(
            { state: 'error', targetKey: 'local', names: ['example'], finishedAt: 1, message: 'x' },
            t
          )
        ].filter((notice): notice is AttentionUpdateNotice => notice !== null)
      : updates === 'cli'
        ? [
            agentCliUpdatesNotice(
              cliGroups.flatMap((group) => group.rows),
              t
            )!
          ]
        : []
  const { headline, dot } = summarizeAttention(
    hosts.map((entry) => entry.summary),
    notices
  )
  const done = (entry: string) => () => {
    log(entry)
    setOpen(false)
  }
  const actions: AttentionPopoverActions = {
    onShowHost: (key) => done(`show ${key}`)(),
    onResumeHost: (key) => done(`resume ${key}`)(),
    onRetryHost: (key) => done(`retry ${key}`)(),
    onResumeAll: done('resume all'),
    onOpenUpdate: (id) => done(`open ${id}`)(),
    onUpdateCli: (row) => log(`update cli ${row.agent}`),
    onUpdateAllClis: () => log('update all clis')
  }
  // A status bar row at the narrowest window: a quiet stand-in for the usage meters on the left.
  return (
    <div className="flex h-[30rem] flex-col justify-end bg-background">
      <div className="relative flex h-6 min-h-[24px] items-center gap-4 overflow-clip border-t border-border bg-[var(--bg-titlebar,var(--card))] px-3 text-xs whitespace-nowrap">
        <div className="flex min-w-0 flex-1 items-center gap-3 text-muted-foreground">
          <span>Used</span>
          <span className="tabular-nums text-foreground">34%</span>
          <span className="tabular-nums text-foreground">20%</span>
        </div>
        {headline ? (
          <StatusBarAttentionPillView
            headline={headline}
            dot={dot}
            hosts={hosts}
            notices={notices}
            cliGroups={cliGroups}
            open={open}
            onOpenChange={setOpen}
            actions={actions}
          />
        ) : null}
      </div>
    </div>
  )
}

function scenario(value: Scenario, width = 600) {
  return defineFixture({ width, render: () => <Bar {...value} /> })
}

export const resumeOneComputer = scenario({
  hosts: [host('local', null, { pendingIds: ids('l', 5) })],
  updates: 'none'
})

export const twoComputers = scenario({
  hosts: [
    host('env-studio', 'studio-mac', { pendingIds: ids('s', 2) }),
    host('env-build', 'build-box', { pendingIds: ids('b', 5) })
  ],
  updates: 'none'
})

export const worstCase = scenario({
  hosts: [
    host('local', null, { pendingIds: ids('l', 3) }),
    host('env-long', 'studio-mac-upstairs-office-render-node-2', { pendingIds: ids('s', 2) }),
    host('env-build', 'build-box', {
      running: { done: 2, total: 5 },
      failureIds: ['f1'],
      retryIds: ['f1']
    })
  ],
  updates: 'all'
})

export const updatesOnly = scenario({ hosts: [], updates: 'all' })

export const oneCliUpdate = scenario({ hosts: [], updates: 'cli' })

export const calm = scenario({ hosts: [], updates: 'none' })
