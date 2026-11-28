import type React from 'react'
import { AlertCircle, CheckCircle2, Loader2, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { MiddleEllipsisLabel } from '../../new-workspace/run-target/MiddleEllipsisLabel'
import {
  AgentCliUpdateList,
  type AgentCliUpdateGroup,
  type AgentCliUpdateRow
} from '../updates/AgentCliUpdateList'
import type { ResumeHostSummary } from './attention-summary'
import type { AttentionUpdateId, AttentionUpdateNotice } from './attention-update-notices'

export type AttentionHostRow = Readonly<{
  key: string
  name: string | null
  summary: ResumeHostSummary
}>

export type AttentionPopoverActions = Readonly<{
  onShowHost: (key: string) => void
  onResumeHost: (key: string) => void
  onRetryHost: (key: string) => void
  onResumeAll: () => void
  onOpenUpdate: (id: AttentionUpdateId) => void
  onUpdateCli: (row: AgentCliUpdateRow) => void
  onUpdateAllClis: () => void
}>

const ICON = 'size-3.5 shrink-0'

function SectionHeading({
  label,
  action
}: {
  label: string
  action?: React.ReactNode
}): React.JSX.Element {
  // Same right inset as the rows, so a heading action lines up with their buttons.
  return (
    <div className="flex min-h-7 items-center gap-2 pr-1 pl-2">
      <span className="text-2xs font-medium text-muted-foreground">{label}</span>
      {action ? <span className="ml-auto">{action}</span> : null}
    </div>
  )
}

function Row({
  icon,
  name,
  status,
  action
}: {
  icon: React.ReactNode
  name: React.ReactNode
  status: string
  action?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex h-9 items-center gap-2 rounded-md pr-1 pl-2">
      {icon}
      {name}
      <span className="ml-auto shrink-0 text-2xs text-muted-foreground tabular-nums">{status}</span>
      {action}
    </div>
  )
}

type HostLine = { id: string; icon: React.ReactNode; status: string; action?: 'resume' | 'retry' }

function hostLines(summary: ResumeHostSummary, t: Translate): HostLine[] {
  const lines: HostLine[] = []
  if (summary.running) {
    lines.push({
      id: 'running',
      icon: <Loader2 className={`${ICON} animate-spin text-muted-foreground`} />,
      status: t('statusBar.attention.resumingProgress', 'Resuming {{done}}/{{total}}', {
        done: summary.running.done,
        total: summary.running.total
      })
    })
  }
  if (summary.pendingIds.length > 0) {
    lines.push({
      id: 'pending',
      icon: <RotateCcw className={`${ICON} text-muted-foreground`} />,
      status: String(summary.pendingIds.length),
      action: 'resume'
    })
  }
  if (summary.failureIds.length > 0) {
    lines.push({
      id: 'failed',
      icon: <AlertCircle className={`${ICON} text-status-warning`} />,
      status: summary.unconfirmed
        ? t('statusBar.attention.toCheck', '{{count}} to check', {
            count: summary.failureIds.length
          })
        : t('statusBar.attention.failed', '{{count}} failed', { count: summary.failureIds.length }),
      action: summary.retryIds.length > 0 ? 'retry' : undefined
    })
  }
  if (summary.resumed > 0) {
    lines.push({
      id: 'resumed',
      icon: <CheckCircle2 className={`${ICON} text-status-success`} />,
      status: t('statusBar.attention.resumed', '{{count}} resumed', { count: summary.resumed })
    })
  }
  return lines
}

export function StatusBarAttentionPopoverBody({
  hosts,
  notices,
  cliGroups,
  actions
}: {
  hosts: readonly AttentionHostRow[]
  notices: readonly AttentionUpdateNotice[]
  cliGroups: readonly AgentCliUpdateGroup[]
  actions: AttentionPopoverActions
}): React.JSX.Element {
  const t = useTranslate()
  const resumable = hosts.filter((host) => host.summary.pendingIds.length > 0).length
  // Agent CLIs keep their own list below, with Update and Update all as before.
  const rowNotices = notices.filter((notice) => notice.id !== 'clis')
  const sections: React.ReactNode[] = []
  if (hosts.length > 0) {
    sections.push(
      <div key="agents" className="flex flex-col p-1">
        <SectionHeading
          label={t('statusBar.attention.agents', 'Agents')}
          action={
            resumable > 1 ? (
              <Button type="button" variant="outline" size="xs" onClick={actions.onResumeAll}>
                {t('statusBar.attention.resumeAll', 'Resume all')}
              </Button>
            ) : null
          }
        />
        {hosts.flatMap((host) => {
          const name = host.name ?? t('statusBar.attention.thisComputer', 'This computer')
          return hostLines(host.summary, t).map((line) => (
            <Row
              key={`${host.key}:${line.id}`}
              icon={line.icon}
              name={
                // Opens the host's resume list, where single agents can be picked.
                <button
                  type="button"
                  title={name}
                  className="-mx-1 flex min-w-0 flex-1 cursor-pointer items-center rounded px-1 text-left text-[13px] hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  onClick={() => actions.onShowHost(host.key)}
                >
                  <MiddleEllipsisLabel text={name} />
                </button>
              }
              status={line.status}
              action={
                line.action === 'resume' ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => actions.onResumeHost(host.key)}
                  >
                    {t('statusBar.attention.resume', 'Resume')}
                  </Button>
                ) : line.action === 'retry' ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => actions.onRetryHost(host.key)}
                  >
                    {t('statusBar.attention.retry', 'Retry')}
                  </Button>
                ) : null
              }
            />
          ))
        })}
      </div>
    )
  }
  if (rowNotices.length > 0) {
    sections.push(
      <div key="updates" className="flex flex-col p-1">
        <SectionHeading label={t('statusBar.attention.updates', 'Updates')} />
        {rowNotices.map((notice) => (
          <Row
            key={notice.id}
            icon={notice.icon}
            name={
              <span title={notice.tooltip} className="min-w-0 flex-1 truncate text-[13px]">
                {notice.name}
              </span>
            }
            status={notice.status}
            action={
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => actions.onOpenUpdate(notice.id)}
              >
                {t('statusBar.attention.open', 'Open')}
              </Button>
            }
          />
        ))}
      </div>
    )
  }
  if (cliGroups.some((group) => group.rows.length > 0)) {
    sections.push(
      <AgentCliUpdateList
        key="clis"
        groups={cliGroups}
        onUpdate={actions.onUpdateCli}
        onUpdateAll={actions.onUpdateAllClis}
      />
    )
  }
  return <div className="flex flex-col divide-y divide-border">{sections}</div>
}
