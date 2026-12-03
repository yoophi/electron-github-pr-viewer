import { ElectronAPI } from '@electron-toolkit/preload'
import type { SettingData } from '@/entities/settings'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      getSettings: () => Promise<SettingData>
      writeSettings: (data: SettingData) => Promise<void>
      getRepositories: (args: { accessToken: string; org: string }) => Promise<any>
      getCachedPullRequests: (args: { repository: string }) => Promise<any[]>
      /** 바뀐 PR 이 없으면 null */
      getPullRequests: (args: { accessToken: string; repository: string }) => Promise<any[] | null>
      saveFile: (args: {
        content: string
        defaultFileName: string
      }) => Promise<{ canceled: boolean; filePath?: string }>
    }
  }
}
