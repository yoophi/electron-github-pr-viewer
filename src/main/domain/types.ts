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

export type GetPullRequestsParams = {
  accessToken: string
  repository: string
}

export type GetRepositoriesParams = {
  accessToken: string
  org: string
}
