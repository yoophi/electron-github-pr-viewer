export type SettingData = {
  accessToken: string
  org: string
  repositories: string[]
  members: Member[]
}

export type Member = {
  name: string
  ids: number[]
  groups: string[]
}

export type RateLimit = {
  limit?: number
  remaining?: number
  /** 한도가 초기화되는 시각(ms) */
  resetAt?: number
  /** 이 시각(ms)까지 GitHub 호출을 건너뛴다 */
  blockedUntil?: number
}

export type GetPullRequestsParams = {
  accessToken: string
  repository: string
}

export type GetRepositoriesParams = {
  accessToken: string
  org: string
}
