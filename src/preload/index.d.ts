import { ElectronAPI } from '@electron-toolkit/preload'
import type { SettingData } from '@/entities/settings'
import type { RateLimit } from '../main/domain/types'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      getSettings: () => Promise<SettingData>
      writeSettings: (data: SettingData) => Promise<void>
      getRepositories: (args: { accessToken: string; org: string }) => Promise<any>
      getRateLimit: () => Promise<RateLimit>
      getCachedPullRequests: (args: { repository: string }) => Promise<any[]>
      getPullRequestBodies: (args: { ids: number[] }) => Promise<Record<number, string | null>>
      getReviewDecisions: (args: {
        accessToken: string
        repository: string
        numbers: number[]
      }) => Promise<Record<number, string | null>>
      /** 바뀐 PR 이 없으면 null */
      getPullRequests: (args: { accessToken: string; repository: string }) => Promise<any[] | null>
      saveFile: (args: {
        content: string
        defaultFileName: string
      }) => Promise<{ canceled: boolean; filePath?: string }>
    }
  }
}
