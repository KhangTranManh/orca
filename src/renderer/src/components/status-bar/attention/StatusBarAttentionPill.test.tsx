// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TooltipProvider } from '../../ui/tooltip'
import { useAppStore } from '@/store/index'
import { requestSkillFreshnessUpdateDialog } from '../../skills/freshness/skill-freshness-update-dialog'
import { EMPTY_RESUME_HOST } from './attention-summary'
import type { AttentionUpdateNotice } from './attention-update-notices'
import type { StatusBarAttention } from './use-status-bar-attention'
import { StatusBarAttentionPill } from './StatusBarAttentionPill'

const attention = vi.hoisted(() => {
  const ref: { current: StatusBarAttention | null } = { current: null }
  return ref
})
vi.mock('./use-status-bar-attention', () => ({
  useStatusBarAttention: () => attention.current
}))
vi.mock('../../skills/freshness/skill-freshness-update-dialog', () => ({
  requestSkillFreshnessUpdateDialog: vi.fn()
}))

function fakeStore() {
  return {
    continueNativeChatRestartOffer: vi.fn(async () => {}),
    reopenNativeChatRestartOffer: vi.fn(async () => {})
  }
}

const notice = (
  id: AttentionUpdateNotice['id'],
  name: string,
  status: string
): AttentionUpdateNotice => ({
  id,
  name,
  status,
  tooltip: status,
  icon: null,
  attention: false
})

let local: ReturnType<typeof fakeStore>
let buildBox: ReturnType<typeof fakeStore>
let studioMac: ReturnType<typeof fakeStore>
const setUpdateCardCollapsed = vi.fn()
const setRemoteServerUpdateDialogOpen = vi.fn()
const checkAgentCliUpdatesOnOpen = vi.fn(async () => {})
const runAgentCliUpdate = vi.fn(async () => true)

beforeEach(() => {
  local = fakeStore()
  buildBox = fakeStore()
  studioMac = fakeStore()
  const value: StatusBarAttention = {
    hosts: [
      {
        key: 'local',
        name: null,
        store: local,
        summary: { ...EMPTY_RESUME_HOST, pendingIds: ['l1', 'l2', 'l3'] }
      },
      {
        key: 'env-build',
        name: 'build-box',
        store: buildBox,
        summary: { ...EMPTY_RESUME_HOST, pendingIds: ['b1', 'b2', 'b3', 'b4', 'b5'] }
      },
      {
        key: 'env-studio',
        name: 'studio-mac',
        store: studioMac,
        summary: { ...EMPTY_RESUME_HOST, failureIds: ['s1'], retryIds: ['s1'] }
      }
    ],
    notices: [
      notice('app', 'Orca', 'Update ready'),
      notice('servers', 'Servers', '1 server update failed'),
      notice('skills', 'Skills', 'Needs attention'),
      notice('clis', 'Agent CLIs', '1 CLI update')
    ],
    cliGroups: [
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
  }
  attention.current = value
  useAppStore.setState({
    setUpdateCardCollapsed,
    setRemoteServerUpdateDialogOpen,
    checkAgentCliUpdatesOnOpen,
    runAgentCliUpdate
  })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderPill() {
  return render(
    <TooltipProvider>
      <StatusBarAttentionPill />
    </TooltipProvider>
  )
}

const pill = () => screen.getByRole('button', { name: /agents to resume/ })

it('shows one count for every computer and a dot for the rest', () => {
  renderPill()
  expect(pill().textContent).toBe('8')
  expect(pill().getAttribute('aria-label')).toBe('8 agents to resume, more waiting')
  expect(pill().querySelector('[data-attention-dot]')).not.toBeNull()
})

it('renders nothing when nothing is pending', () => {
  attention.current = { hosts: [], notices: [], cliGroups: [] }
  const { container } = renderPill()
  expect(container.textContent).toBe('')
})

it('resumes, retries and shows each computer through its own resume store', async () => {
  const user = userEvent.setup()
  renderPill()
  await user.click(pill())
  expect(checkAgentCliUpdatesOnOpen).toHaveBeenCalledTimes(1)
  const resumeButtons = await screen.findAllByRole('button', { name: 'Resume' })
  await user.click(resumeButtons[1]!)
  expect(buildBox.continueNativeChatRestartOffer).toHaveBeenCalledWith([
    'b1',
    'b2',
    'b3',
    'b4',
    'b5'
  ])
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Resume all' })).toBeNull())

  await user.click(pill())
  await user.click(await screen.findByRole('button', { name: 'Resume all' }))
  expect(local.continueNativeChatRestartOffer).toHaveBeenCalledWith(['l1', 'l2', 'l3'])
  expect(buildBox.continueNativeChatRestartOffer).toHaveBeenCalledTimes(2)
  expect(studioMac.continueNativeChatRestartOffer).not.toHaveBeenCalled()

  await user.click(pill())
  await user.click(await screen.findByRole('button', { name: 'Retry' }))
  expect(studioMac.continueNativeChatRestartOffer).toHaveBeenCalledWith(['s1'])

  await user.click(pill())
  await user.click(await screen.findByRole('button', { name: 'This computer' }))
  expect(local.reopenNativeChatRestartOffer).toHaveBeenCalledTimes(1)
})

it('opens each update with the action its status item had', async () => {
  const user = userEvent.setup()
  renderPill()
  const openRow = async (index: number) => {
    await user.click(pill())
    const opens = await screen.findAllByRole('button', { name: 'Open' })
    await user.click(opens[index]!)
  }
  await openRow(0)
  expect(setUpdateCardCollapsed).toHaveBeenCalledWith(false)
  await openRow(1)
  expect(setRemoteServerUpdateDialogOpen).toHaveBeenCalledWith(true)
  await openRow(2)
  expect(requestSkillFreshnessUpdateDialog).toHaveBeenCalledTimes(1)

  await user.click(pill())
  await user.click(await screen.findByRole('button', { name: 'Update' }))
  expect(runAgentCliUpdate).toHaveBeenCalledWith({ kind: 'local' }, 'claude')
})

it('opens from the keyboard and returns focus to the pill on Escape', async () => {
  const user = userEvent.setup()
  renderPill()
  pill().focus()
  await user.keyboard('{Enter}')
  expect(await screen.findByRole('button', { name: 'Resume all' })).toBeTruthy()
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Resume all' })).toBeNull())
  expect(document.activeElement).toBe(pill())
})
