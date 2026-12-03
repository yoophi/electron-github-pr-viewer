import { ipcMain, dialog, BrowserWindow } from 'electron'
import { writeFile } from 'fs/promises'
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
