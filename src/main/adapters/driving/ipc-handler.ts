import { app, ipcMain, dialog, BrowserWindow } from 'electron'
import { appendFile, mkdir, writeFile } from 'fs/promises'
import { join } from 'path'
import type { GetSettings } from '../../application/use-cases/get-settings'
import type { SaveSettings } from '../../application/use-cases/save-settings'
import type { GetRepositories } from '../../application/use-cases/get-repositories'
import type { GetPullRequests } from '../../application/use-cases/get-pull-requests'
import type { GetRateLimit } from '../../application/use-cases/get-rate-limit'

type IPCResponse<T> = {
  error: boolean
  message?: string
  data: T
}

function ok<T>(data: T): IPCResponse<T> {
  return { error: false, data }
}

function fail<T>(message: string, data: T): IPCResponse<T> {
  return { error: true, message, data }
}

// 실패 이력을 JSON 한 줄씩 남긴다. GitHub 오류는 요청 URL(토큰 없음)로 저장소를 알 수 있다
async function logFailure(label: string, err: any): Promise<void> {
  const line = JSON.stringify({
    at: new Date().toISOString(),
    label,
    status: err?.status,
    url: err?.request?.url,
    message: err instanceof Error ? err.message : String(err)
  })
  try {
    const dir = app.getPath('logs')
    await mkdir(dir, { recursive: true })
    await appendFile(join(dir, 'api-errors.log'), line + '\n')
  } catch {
    // 기록 실패가 원래 응답을 막지 않게 한다
  }
}

async function handleWith<T>(
  fn: () => T | Promise<T>,
  label: string,
  fallback: T
): Promise<IPCResponse<T>> {
  try {
    const data = await fn()
    return ok(data)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error'
    await logFailure(label, err)
    return fail(`${label}: ${message}`, fallback)
  }
}

type UseCases = {
  getSettings: GetSettings
  saveSettings: SaveSettings
  getRepositories: GetRepositories
  getPullRequests: GetPullRequests
  getRateLimit: GetRateLimit
}

export function registerIpcHandlers(useCases: UseCases): void {
  ipcMain.handle('get-settings', () =>
    handleWith(() => useCases.getSettings.execute(), 'failed to load settings', {
      accessToken: '',
      org: '',
      repositories: [],
      members: []
    })
  )

  ipcMain.handle('write-settings', (_, data) =>
    handleWith(() => useCases.saveSettings.execute(data), 'failed to save settings', undefined)
  )

  ipcMain.handle('get-repositories', (_, params) =>
    handleWith(() => useCases.getRepositories.execute(params), 'failed to get repositories', [])
  )

  ipcMain.handle('get-rate-limit', () =>
    handleWith(() => useCases.getRateLimit.execute(), 'failed to read rate limit', {})
  )

  ipcMain.handle('get-cached-pull-requests', (_, params) =>
    handleWith(
      () => useCases.getPullRequests.cached(params.repository),
      'failed to read cached pull requests',
      []
    )
  )

  ipcMain.handle('get-pull-request-bodies', (_, params) =>
    handleWith(
      () => useCases.getPullRequests.bodies(params.ids),
      'failed to read pull request bodies',
      {}
    )
  )

  ipcMain.handle('get-review-decisions', (_, params) =>
    handleWith(
      () => useCases.getPullRequests.reviewDecisions(params),
      'failed to get review decisions',
      {}
    )
  )

  ipcMain.handle('get-pull-requests', (_, params) =>
    handleWith(() => useCases.getPullRequests.execute(params), 'failed to get pull requests', [])
  )

  ipcMain.handle('save-file', (event, { content, defaultFileName }) =>
    handleWith(
      async () => {
        const win = BrowserWindow.fromWebContents(event.sender)
        const result = await dialog.showSaveDialog(win!, {
          defaultPath: defaultFileName,
          filters: [{ name: 'Markdown', extensions: ['md'] }]
        })
        if (result.canceled || !result.filePath) return { canceled: true }
        await writeFile(result.filePath, content, 'utf-8')
        return { canceled: false, filePath: result.filePath }
      },
      'failed to save file',
      { canceled: true }
    )
  )
}
