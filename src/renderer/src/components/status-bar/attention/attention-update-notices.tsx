import type React from 'react'
import { AlertCircle, CheckCircle2, Clock3, Download, Loader2, RefreshCw } from 'lucide-react'
import type { Translate } from '@/i18n/use-translate'
import type { AppState } from '@/store/types'
import { getUpdateInstallBlockGuidance } from '../../maintenance/update-card/update-install-block-guidance'
import type { SkillUpdateRun } from '../../skills/freshness/skill-update-run-store'
import { updatedSkillsLabel } from '../../skills/freshness/skill-plan-op-copy'
import {
  agentCliUpdateBusy,
  type AgentCliUpdateHostRow
} from '../../../../../shared/agent-launch/installation/agent-cli-update-runs'

export type AttentionUpdateId = 'app' | 'servers' | 'skills' | 'clis'

/** One pending update as a popover row; the pill counts these and opens them with their own actions. */
export type AttentionUpdateNotice = Readonly<{
  id: AttentionUpdateId
  icon: React.ReactNode
  name: string
  status: string
  tooltip: string
  /** Failed or waiting on the person, so the pill's dot shows. */
  attention: boolean
}>

const ICON = 'size-3.5 shrink-0'

/** The app update card's states the status bar has always surfaced: downloading, ready, failed. */
export function appUpdateNotice(
  status: AppState['updateStatus'],
  t: Translate
): AttentionUpdateNotice | null {
  if (status.state !== 'downloading' && status.state !== 'downloaded' && status.state !== 'error') {
    return null
  }
  const name = t('statusBar.attention.orca', 'Orca')
  if (status.state === 'downloading') {
    const pct = Math.max(0, Math.min(100, Math.round(status.percent)))
    return {
      id: 'app',
      name,
      icon: <Download className={`${ICON} text-muted-foreground`} />,
      status: `${pct}%`,
      tooltip: t(
        'auto.components.status.bar.UpdateStatusSegment.248ee5d8ef',
        'Orca v{{value0}} downloading… {{value1}}%',
        { value0: status.version, value1: pct }
      ),
      attention: false
    }
  }
  if (status.state === 'error' && status.installBlock) {
    return {
      id: 'app',
      name,
      icon: <Clock3 className={`${ICON} text-muted-foreground`} />,
      status: t('updates.installBlock.waitingLabel', 'Update waiting'),
      tooltip: getUpdateInstallBlockGuidance(status.installBlock, t).explainer,
      attention: true
    }
  }
  if (status.state === 'downloaded' && status.installing) {
    return {
      id: 'app',
      name,
      icon: <Loader2 className={`${ICON} animate-spin text-muted-foreground`} />,
      status: t('updates.installBlock.preparingLabel', 'Preparing update'),
      tooltip: t(
        'updates.installBlock.preparingSummary',
        'Checking running Orca instances before restarting.'
      ),
      attention: false
    }
  }
  const linuxRecovery =
    status.state === 'error' && status.recovery?.kind === 'linux-package-install'
      ? status.recovery
      : null
  const readyVersion =
    status.state === 'downloaded' || status.installOnQuit ? status.version : linuxRecovery?.version
  if (readyVersion !== undefined) {
    return {
      id: 'app',
      name,
      icon: <CheckCircle2 className={`${ICON} text-status-success`} />,
      status: t('auto.components.status.bar.UpdateStatusSegment.57a29c3b0e', 'Update ready'),
      tooltip: t(
        'auto.components.status.bar.UpdateStatusSegment.9d13213a56',
        'Orca v{{value0}} ready to install',
        { value0: readyVersion }
      ),
      attention: false
    }
  }
  return {
    id: 'app',
    name,
    icon: <AlertCircle className={`${ICON} text-status-warning`} />,
    status: t('auto.components.status.bar.UpdateStatusSegment.8533c12c3c', 'Update failed'),
    tooltip: t(
      'auto.components.status.bar.UpdateStatusSegment.2201df6987',
      'Update failed — click to see details'
    ),
    attention: true
  }
}

export function serverUpdatesNotice(
  entries: readonly { phase: string }[],
  running: boolean,
  t: Translate
): AttentionUpdateNotice | null {
  const failed = entries.filter((entry) => entry.phase === 'failed').length
  const updated = entries.filter((entry) => entry.phase === 'updated').length
  if (!running && failed === 0 && updated === 0) {
    return null
  }
  const name = t('statusBar.attention.servers', 'Servers')
  if (running) {
    const cohort = entries.filter((entry) =>
      ['queued', 'checking-update', 'downloading', 'restarting', 'updated', 'failed'].includes(
        entry.phase
      )
    ).length
    return {
      id: 'servers',
      name,
      icon: <RefreshCw className={`${ICON} animate-spin text-muted-foreground`} />,
      status: t(
        'auto.components.status.bar.RemoteServerUpdateStatusSegment.updating',
        'Updating {{value0}}/{{value1}}',
        { value0: updated + failed, value1: cohort }
      ),
      tooltip: t(
        'auto.components.status.bar.RemoteServerUpdateStatusSegment.updatingTooltip',
        'Remote Orca Server updates are in progress'
      ),
      attention: false
    }
  }
  if (failed > 0) {
    return {
      id: 'servers',
      name,
      icon: <AlertCircle className={`${ICON} text-destructive`} />,
      status: t(
        'auto.components.status.bar.RemoteServerUpdateStatusSegment.failedCount',
        '{{count}} server updates failed',
        { count: failed, defaultValue_one: '{{count}} server update failed' }
      ),
      tooltip: t(
        'auto.components.status.bar.RemoteServerUpdateStatusSegment.failedTooltip',
        'Open Remote Orca Server updates to review and retry'
      ),
      attention: true
    }
  }
  return {
    id: 'servers',
    name,
    icon: <CheckCircle2 className={`${ICON} text-muted-foreground`} />,
    status: t(
      'auto.components.status.bar.RemoteServerUpdateStatusSegment.updatedCount',
      '{{count}} servers updated',
      { count: updated, defaultValue_one: '{{count}} server updated' }
    ),
    tooltip: t(
      'auto.components.status.bar.RemoteServerUpdateStatusSegment.updatedTooltip',
      'Remote Orca Server updates completed'
    ),
    attention: false
  }
}

export function skillUpdateNotice(run: SkillUpdateRun, t: Translate): AttentionUpdateNotice | null {
  if (run.state === 'idle') {
    return null
  }
  const name = t('statusBar.attention.skills', 'Skills')
  if (run.state === 'running') {
    return {
      id: 'skills',
      name,
      icon: <Loader2 className={`${ICON} animate-spin text-muted-foreground`} />,
      status: t(
        'auto.components.status.bar.SkillUpdateStatusSegment.runningLabel',
        'Updating skills'
      ),
      tooltip:
        run.names.length === 1
          ? t(
              'auto.components.status.bar.SkillUpdateStatusSegment.runningOne',
              'Updating {{value0}}…',
              {
                value0: run.names[0]
              }
            )
          : t(
              'auto.components.status.bar.SkillUpdateStatusSegment.runningSkills',
              'Updating {{count}} skills…',
              { count: run.names.length, defaultValue_one: 'Updating {{count}} skill…' }
            ),
      attention: false
    }
  }
  if (run.state === 'done' && run.summary.ok && !run.needsAttention) {
    return {
      id: 'skills',
      name,
      icon: <CheckCircle2 className={`${ICON} text-status-success`} />,
      status: t(
        'auto.components.status.bar.SkillUpdateStatusSegment.successLabel',
        'Skills updated'
      ),
      tooltip: updatedSkillsLabel(run.summary, t),
      attention: false
    }
  }
  return {
    id: 'skills',
    name,
    icon: <AlertCircle className={`${ICON} text-status-warning`} />,
    status: t('auto.components.skills.skillPlanOpCopy.needsAttention', 'Needs attention'),
    tooltip: t(
      'auto.components.status.bar.SkillUpdateStatusSegment.attentionTooltip',
      'Some skill updates were skipped — click to see details'
    ),
    attention: true
  }
}

/** Counted once in the pill; the popover lists every CLI with its own Update action. */
export function agentCliUpdatesNotice(
  rows: readonly AgentCliUpdateHostRow[],
  t: Translate
): AttentionUpdateNotice | null {
  if (rows.length === 0) {
    return null
  }
  const name = t('statusBar.attention.agentClis', 'Agent CLIs')
  if (rows.some(agentCliUpdateBusy)) {
    return {
      id: 'clis',
      name,
      icon: <Loader2 className={`${ICON} animate-spin text-muted-foreground`} />,
      status: t('agentCliUpdate.statusUpdating', 'Updating CLIs'),
      tooltip: t('agentCliUpdate.statusUpdatingTooltip', 'Agent CLI updates are running'),
      attention: false
    }
  }
  if (rows.some((row) => row.run?.phase === 'failed')) {
    return {
      id: 'clis',
      name,
      icon: <AlertCircle className={`${ICON} text-destructive`} />,
      status: t('agentCliUpdate.statusFailed', 'CLI update failed'),
      tooltip: t('agentCliUpdate.statusFailedTooltip', 'Open to see what went wrong'),
      attention: true
    }
  }
  return {
    id: 'clis',
    name,
    icon: <Download className={`${ICON} text-muted-foreground`} />,
    status: t('agentCliUpdate.statusCount', '{{count}} CLI updates', {
      count: rows.length,
      defaultValue_one: '{{count}} CLI update'
    }),
    tooltip: t('agentCliUpdate.statusTooltip', 'Newer agent CLI versions are out'),
    attention: false
  }
}
