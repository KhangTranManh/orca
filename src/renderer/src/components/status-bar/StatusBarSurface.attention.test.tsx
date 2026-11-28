// @vitest-environment happy-dom
import { cleanup, render, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TooltipProvider } from '../ui/tooltip'
import { useAppStore } from '@/store/index'
import type { RemoteServerUpdateEntry } from '../../../../shared/remote-runtime/host-updates/remote-server-update-entry'
import type * as RestartStoreModule from '../native-chat-recovery/offers/native-chat-resume-on-restart-store'
import type { ResumeCandidate } from '../native-chat-recovery/tree/native-chat-resume-on-restart-grouping'
import { StatusBarSurface } from './StatusBarSurface'

const chat = (sessionId: string): ResumeCandidate => ({
  sessionId,
  workspaceId: 'example-workspace',
  agent: 'claude',
  trigger: 'update',
  latestPrompt: 'Example prompt',
  recordedAt: 1
})

const fixtures = vi.hoisted(() => {
  type Offer = { candidates: unknown[]; failed: never[]; listedAt: number }
  const localOffer: Offer = { candidates: [], failed: [], listedAt: 1 }
  const remoteOffer: Offer = { candidates: [], failed: [], listedAt: 1 }
  const remoteStore = {
    target: { kind: 'environment', environmentId: 'env-build' },
    subscribe: () => () => {},
    getNativeChatRestartOffer: () => remoteOffer,
    getNativeChatRestartRun: () => null,
    reopenNativeChatRestartOffer: async () => {},
    continueNativeChatRestartOffer: async () => {}
  }
  return { localOffer, remoteOffer, remoteStore }
})

vi.mock('./composition/use-status-bar-controller', () => ({
  useStatusBarController: () => ({
    floatingTerminalActionLabel: 'Show Floating Workspace',
    floatingTerminalShortcut: '',
    petEnabled: false,
    setMenuOpen: () => {},
    setMenuPoint: () => {},
    showFloatingTerminalToggle: false,
    showFloatingWorkspaceAttentionDot: false,
    showGitBlame: false,
    showPorts: false,
    showResourceUsage: false,
    showSsh: false
  })
}))
vi.mock('./StatusBarUsageArea', () => ({ StatusBarUsageArea: () => null }))
vi.mock('./composition/StatusBarVisibilityMenu', () => ({ StatusBarVisibilityMenu: () => null }))
vi.mock('./CaffeinateStatusSegment', () => ({ CaffeinateStatusSegment: () => null }))
vi.mock('./plugins/PluginStatusBarItems', () => ({ PluginStatusBarItems: () => null }))
vi.mock('@/components/agent-cli-update/use-agent-cli-update-groups', () => ({
  useAgentCliUpdateGroups: () => [
    {
      hostKey: '',
      label: null,
      rows: [
        {
          hostKey: '',
          agent: 'claude',
          update: {
            agent: 'claude',
            installedVersion: '2.1.0',
            latestVersion: '2.2.0',
            command: 'claude update',
            runnable: true
          },
          run: null
        }
      ]
    }
  ]
}))
vi.mock('../skills/freshness/skill-update-run-store', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useLatestSkillUpdateRun: () => ({
    state: 'running',
    targetKey: 'local',
    names: ['example-skill'],
    startedAt: 1
  })
}))
vi.mock(
  '../native-chat-recovery/offers/native-chat-resume-on-restart-store',
  async (importOriginal) => {
    const actual = await importOriginal<typeof RestartStoreModule>()
    return {
      ...actual,
      useLocalRestartOffersEnabled: () => true,
      useNativeChatRestartOffer: (_enabled: boolean, store: unknown) =>
        store === fixtures.remoteStore ? fixtures.remoteOffer : fixtures.localOffer,
      useNativeChatRestartRun: () => null
    }
  }
)
vi.mock('../native-chat-recovery/offers/native-chat-restart-runtimes', () => ({
  useNativeChatRestartRuntimes: () => [
    { environment: { id: 'env-build', name: 'build-box' }, store: fixtures.remoteStore }
  ]
}))

beforeEach(() => {
  fixtures.localOffer.candidates = ['l1', 'l2', 'l3'].map(chat)
  fixtures.remoteOffer.candidates = ['b1', 'b2', 'b3', 'b4', 'b5'].map(chat)
  const failedServer: RemoteServerUpdateEntry = {
    environmentId: 'env-build',
    name: 'build-box',
    phase: 'failed',
    currentVersion: '1.4.0',
    targetVersion: '1.5.0',
    progress: null,
    runtimeId: null,
    liveTabCount: 0,
    liveLeafCount: 0,
    support: null,
    error: 'Example failure'
  }
  useAppStore.setState({
    updateStatus: { state: 'downloaded', version: '1.5.0' },
    remoteServerUpdates: new Map([['env-build', failedServer]]),
    remoteServerUpdatesRunning: false
  })
})
afterEach(cleanup)

it('keeps resume and update status out of the bar, except for one pill', () => {
  const { container } = render(
    <TooltipProvider>
      <StatusBarSurface floatingTerminalOpen={false} />
    </TooltipProvider>
  )
  const bar = within(container.querySelector<HTMLElement>('[data-orca-status-bar]')!)
  for (const text of [
    /agents? to resume/,
    /CLI update/,
    'Update ready',
    /server updates? failed/,
    'Updating skills'
  ]) {
    expect(bar.queryByText(text)).toBeNull()
  }
  // Plugins opens from the bar's right-click menu now, not an icon of its own.
  expect(bar.queryByRole('button', { name: 'Plugins' })).toBeNull()
  const pills = container.querySelectorAll('[data-status-bar-attention]')
  expect(pills).toHaveLength(1)
  expect(pills[0]!.textContent).toBe('8')
})
