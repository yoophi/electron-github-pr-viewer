import { useState, type FormEvent } from 'react'
import { toast, toastError } from '@/shared/hooks/use-toast'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Popover, PopoverAnchor, PopoverContent } from '@/shared/ui/popover'
import { useSettingStore } from '../api'

type Props = {
  user: { id: number; login: string }
  className?: string
}

// 우클릭으로 실명을 입력해 설정 파일 members 에 저장한다.
export function GithubUserName({ user, className }: Props): JSX.Element {
  const realName = useSettingStore((s) => s.memberIdMap[user.id]?.name)
  const saveMemberName = useSettingStore((s) => s.saveMemberName)
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const nameDisplay = useSettingStore((s) => s.setting?.nameDisplay ?? 'login')
  const label =
    !realName || nameDisplay === 'login'
      ? user.login
      : nameDisplay === 'name'
        ? realName
        : `${user.login} (${realName})`

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault()
    try {
      await saveMemberName(user.id, value)
      setOpen(false)
      toast({
        title: value.trim()
          ? `${user.login} 실명을 저장했습니다`
          : `${user.login} 실명을 지웠습니다`
      })
    } catch (err) {
      toastError('실명 저장 실패', err)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <span
          className={className}
          title={`@${user.login} · 우클릭해서 실명 입력`}
          onContextMenu={(e) => {
            e.preventDefault()
            setValue(realName ?? '')
            setOpen(true)
          }}
        >
          {label}
        </span>
      </PopoverAnchor>
      <PopoverContent className="w-64" onClick={(e) => e.stopPropagation()}>
        <form onSubmit={onSubmit} className="space-y-2">
          <label htmlFor={`real-name-${user.id}`} className="text-sm font-medium">
            @{user.login} 실명
          </label>
          <Input
            id={`real-name-${user.id}`}
            autoFocus
            value={value}
            placeholder="비우고 저장하면 삭제"
            onChange={(e) => setValue(e.target.value)}
            // 한글 조합 중 Enter 는 조합 확정에만 쓰여 폼 제출이 안 되므로 직접 제출한다
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.nativeEvent.isComposing) {
                e.preventDefault()
                e.currentTarget.form?.requestSubmit()
              }
            }}
          />
          <Button type="submit" size="sm" className="w-full">
            저장
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}
