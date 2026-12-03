import { create } from 'zustand'
import { devtools } from 'zustand/middleware'
import { SettingData, Member } from '../model/setting'
import { toastError } from '@/shared/hooks/use-toast'

type State = {
  setting?: SettingData
  members: Record<string, Member>
  memberIdMap: Record<number, Member>
  initialized: boolean
  error?: string
}

type Actions = {
  init: () => Promise<void>
  saveSettings: (partial: Partial<SettingData>) => Promise<void>
  saveMemberName: (id: number, name: string) => Promise<void>
}

function buildMemberMaps(setting: SettingData) {
  const members = (setting.members ?? []).reduce(
    (prev, curr) => {
      prev[curr.name] = curr
      return prev
    },
    {} as Record<string, Member>
  )
  const memberIdMap = (setting.members ?? []).reduce(
    (prev, curr) => {
      curr.ids.forEach((id) => {
        prev[id] = curr
      })
      return prev
    },
    {} as Record<number, Member>
  )
  return { members, memberIdMap }
}

// id 를 기존 멤버에서 떼어내고(빈 멤버는 삭제), name 이 있으면 같은 이름 멤버에 붙이거나 새로 만든다.
function withMemberName(members: Member[], id: number, name: string): Member[] {
  const next = members
    .map((m) => ({ ...m, ids: m.ids.filter((i) => i !== id) }))
    .filter((m) => m.ids.length > 0 || m.groups.length > 0)
  if (!name) return next
  const same = next.find((m) => m.name === name)
  if (same) same.ids.push(id)
  else next.push({ name, ids: [id], groups: [] })
  return next
}

const initialState: State = { members: {}, memberIdMap: {}, initialized: false }

export const useSettingStore = create<State & Actions>()(
  devtools(
    (set, get) => ({
      ...initialState,
      init: async (): Promise<void> => {
        if (get().initialized) return
        try {
          const setting = await window.api.getSettings()
          set({ setting, ...buildMemberMaps(setting), initialized: true, error: undefined })
        } catch (err) {
          set({ initialized: true, error: err instanceof Error ? err.message : String(err) })
          toastError('설정 불러오기 실패', err)
        }
      },
      // 현재 설정에 합쳐 통째로 저장한다 (main 은 넘겨받은 필드로 덮어쓴다)
      saveSettings: async (partial: Partial<SettingData>): Promise<void> => {
        const current = get().setting
        if (!current) throw new Error('설정이 로드되지 않았습니다.')
        const setting = { ...current, ...partial }
        await window.api.writeSettings(setting)
        set({ setting, ...buildMemberMaps(setting), error: undefined })
      },
      saveMemberName: (id: number, name: string): Promise<void> =>
        get().saveSettings({
          members: withMemberName(get().setting?.members ?? [], id, name.trim())
        })
    }),
    { store: 'useSettingStore' }
  )
)
