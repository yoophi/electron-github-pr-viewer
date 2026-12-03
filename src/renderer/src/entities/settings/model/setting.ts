export type Member = {
  name: string
  ids: number[]
  groups: string[]
}

export type Setting = {
  accessToken: string
  org: string
  repositories: string
  members: Member[]
}

/** username 표시 방식: username 만 / 이름만 / username (이름) */
export type NameDisplay = 'login' | 'name' | 'both'

export type SettingData = {
  accessToken: string
  org: string
  repositories: string[]
  members: Member[]
  nameDisplay?: NameDisplay
}
