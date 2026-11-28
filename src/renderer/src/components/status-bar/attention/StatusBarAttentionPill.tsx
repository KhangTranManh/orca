import React, { useState } from 'react'
import { AlertCircle, CheckCircle2, Download, Loader2, RotateCcw } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { agentCliUpdateHostTarget } from '@/store/slices/runtime-host-updates/agent-cli-updates'
import { agentCliUpdateStartable } from '../../../../../shared/agent-launch/installation/agent-cli-update-runs'
import { requestSkillFreshnessUpdateDialog } from '../../skills/freshness/skill-freshness-update-dialog'
import { STATUS_BAR_CONTEXT_MENU_EXEMPT_PROPS } from '../composition/status-bar-context-menu-policy'
import { runAgentCliUpdateRow, type AgentCliUpdateGroup } from '../updates/AgentCliUpdateList'
import { summarizeAttention, type AttentionHeadline } from './attention-summary'
import type { AttentionUpdateId, AttentionUpdateNotice } from './attention-update-notices'
import {
  StatusBarAttentionPopoverBody,
  type AttentionHostRow,
  type AttentionPopoverActions
} from './StatusBarAttentionPopover'
import { useStatusBarAttention } from './use-status-bar-attention'

function headlineIcon(headline: AttentionHeadline): React.ReactNode {
  switch (headline.kind) {
    case 'resume':
      return <RotateCcw className="size-3" />
    case 'resuming':
      return <Loader2 className="size-3 animate-spin" />
    case 'failed':
      return <AlertCircle className="size-3 text-status-warning" />
    case 'resumed':
      return <CheckCircle2 className="size-3 text-status-success" />
    case 'updates':
      return <Download className="size-3" />
  }
}

function headlineLabel(headline: AttentionHeadline): string {
  return headline.kind === 'resuming'
    ? `${headline.done}/${headline.total}`
    : String(headline.count)
}

function headlineAria(headline: AttentionHeadline, t: Translate): string {
  switch (headline.kind) {
    case 'resume':
      return t(
        'auto.components.status.bar.NativeChatResumeStatusSegment.labelCount',
        '{{count}} agents to resume',
        {
          count: headline.count,
          defaultValue_one: '{{count}} agent to resume'
        }
      )
    case 'resuming':
      return t(
        'auto.components.status.bar.NativeChatResumeStatusSegment.resumingProgressLabel',
        'Resuming agents {{value0}}/{{value1}}',
        { value0: headline.done, value1: headline.total }
      )
    case 'failed':
      return t(
        'auto.components.status.bar.NativeChatResumeStatusSegment.chatsFailedLabel',
        '{{count}} agents failed to resume',
        { count: headline.count, defaultValue_one: '{{count}} agent failed to resume' }
      )
    case 'resumed':
      return t(
        'auto.components.status.bar.NativeChatResumeStatusSegment.resumedLabelCount',
        '{{count}} agents resumed',
        { count: headline.count, defaultValue_one: '{{count}} agent resumed' }
      )
    case 'updates':
      return t('statusBar.attention.updatesCount', '{{count}} updates', {
        count: headline.count,
        defaultValue_one: '{{count}} update'
      })
  }
}

export type StatusBarAttentionPillViewProps = Readonly<{
  headline: AttentionHeadline
  dot: boolean
  hosts: readonly AttentionHostRow[]
  notices: readonly AttentionUpdateNotice[]
  cliGroups: readonly AgentCliUpdateGroup[]
  open: boolean
  onOpenChange: (open: boolean) => void
  actions: AttentionPopoverActions
}>

/** One pill at the bar's right edge: the most pressing agent count, a dot for anything else. */
export function StatusBarAttentionPillView({
  headline,
  dot,
  hosts,
  notices,
  cliGroups,
  open,
  onOpenChange,
  actions
}: StatusBarAttentionPillViewProps): React.JSX.Element {
  const t = useTranslate()
  const aria = dot
    ? t('statusBar.attention.ariaWithMore', '{{headline}}, more waiting', {
        headline: headlineAria(headline, t)
      })
    : headlineAria(headline, t)
  const tooltip =
    headline.kind === 'updates'
      ? t('statusBar.attention.updates', 'Updates')
      : t('statusBar.attention.agents', 'Agents')
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              data-status-bar-attention=""
              {...STATUS_BAR_CONTEXT_MENU_EXEMPT_PROPS}
              // Why -ml-1: keeps the strip's 12px item gap rather than the bar's 16px.
              className="-ml-1 inline-flex h-[18px] shrink-0 cursor-pointer items-center gap-1 rounded-full bg-foreground/[0.06] px-1.5 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring data-[state=open]:bg-foreground/10"
              aria-label={aria}
            >
              <span className="relative inline-flex">
                {headlineIcon(headline)}
                {dot ? (
                  // Why: the warning tone is Orca's "needs attention" color.
                  <span
                    aria-hidden
                    data-attention-dot=""
                    className="pointer-events-none absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-status-warning ring-1 ring-[var(--bg-titlebar,var(--card))]"
                  />
                ) : null}
              </span>
              <span className="text-[11px] tabular-nums text-foreground">
                {headlineLabel(headline)}
              </span>
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={6}>
          {tooltip}
        </TooltipContent>
      </Tooltip>
      <PopoverContent
        {...STATUS_BAR_CONTEXT_MENU_EXEMPT_PROPS}
        side="top"
        align="end"
        sideOffset={6}
        className="w-80 max-w-[calc(100vw-1rem)]"
      >
        {/* Why a wrapper: the popover owns its own styling; the scroll box lives inside it. */}
        <div className="max-h-[min(32rem,var(--radix-popover-content-available-height))] overflow-y-auto scrollbar-sleek">
          <StatusBarAttentionPopoverBody
            hosts={hosts}
            notices={notices}
            cliGroups={cliGroups}
            actions={actions}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}

// A CLI the user updated in a terminal clears once its host is asked again.
function checkCliUpdatesOnOpen(groups: readonly AgentCliUpdateGroup[]): void {
  const { checkAgentCliUpdatesOnOpen } = useAppStore.getState()
  for (const group of groups) {
    void checkAgentCliUpdatesOnOpen(agentCliUpdateHostTarget(group.hostKey))
  }
}

function openUpdate(id: AttentionUpdateId): void {
  const state = useAppStore.getState()
  if (id === 'app') {
    state.setUpdateCardCollapsed(false)
  } else if (id === 'servers') {
    state.setRemoteServerUpdateDialogOpen(true)
  } else if (id === 'skills') {
    requestSkillFreshnessUpdateDialog()
  }
}

/** Replaces the resume and update status items; each row runs the action its item had. */
export function StatusBarAttentionPill(): React.JSX.Element | null {
  const { hosts, notices, cliGroups } = useStatusBarAttention()
  const [open, setOpen] = useState(false)
  const { headline, dot } = summarizeAttention(
    hosts.map((host) => host.summary),
    notices
  )
  if (!headline) {
    return null
  }
  const hostByKey = (key: string) => hosts.find((host) => host.key === key)
  const actions: AttentionPopoverActions = {
    onShowHost: (key) => {
      setOpen(false)
      void hostByKey(key)?.store.reopenNativeChatRestartOffer()
    },
    onResumeHost: (key) => {
      const host = hostByKey(key)
      setOpen(false)
      if (host) {
        void host.store.continueNativeChatRestartOffer(host.summary.pendingIds)
      }
    },
    onRetryHost: (key) => {
      const host = hostByKey(key)
      setOpen(false)
      if (host) {
        void host.store.continueNativeChatRestartOffer(host.summary.retryIds)
      }
    },
    onResumeAll: () => {
      setOpen(false)
      for (const host of hosts) {
        if (host.summary.pendingIds.length > 0) {
          void host.store.continueNativeChatRestartOffer(host.summary.pendingIds)
        }
      }
    },
    onOpenUpdate: (id) => {
      setOpen(false)
      openUpdate(id)
    },
    onUpdateCli: runAgentCliUpdateRow,
    onUpdateAllClis: () => {
      cliGroups
        .flatMap((group) => group.rows)
        .filter(agentCliUpdateStartable)
        .forEach(runAgentCliUpdateRow)
    }
  }
  return (
    <StatusBarAttentionPillView
      headline={headline}
      dot={dot}
      hosts={hosts}
      notices={notices}
      cliGroups={cliGroups}
      open={open}
      onOpenChange={(next) => {
        if (next) {
          checkCliUpdatesOnOpen(cliGroups)
        }
        setOpen(next)
      }}
      actions={actions}
    />
  )
}
