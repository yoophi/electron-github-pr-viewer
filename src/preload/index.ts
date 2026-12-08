import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// main 의 { error, message, data } 응답을 여기서 한 번만 풀고, 실패는 throw 한다.
async function invoke(channel: string, args?: unknown): Promise<unknown> {
  const result = await ipcRenderer.invoke(channel, args)
  if (result.error) throw new Error(result.message)
  return result.data
}

// Custom APIs for renderer
const api = {
  getSettings: () => invoke('get-settings'),
  writeSettings: (command) => invoke('write-settings', command),
  getRepositories: (command) => invoke('get-repositories', command),
  getRateLimit: () => invoke('get-rate-limit'),
  getCachedPullRequests: (command) => invoke('get-cached-pull-requests', command),
  getPullRequestBodies: (command) => invoke('get-pull-request-bodies', command),
  getReviewDecisions: (command) => invoke('get-review-decisions', command),
  getPullRequests: (command) => invoke('get-pull-requests', command),
  saveFile: (args: { content: string; defaultFileName: string }) => invoke('save-file', args)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
