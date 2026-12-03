import { toastError } from '@/shared/hooks/use-toast'
import { Button } from '@/shared/ui/button'
import { useSettingStore, type NameDisplay } from '@/entities/settings'

const OPTIONS: { value: NameDisplay; label: string }[] = [
  { value: 'login', label: 'username 만' },
  { value: 'name', label: '이름만' },
  { value: 'both', label: 'username (이름)' }
]

export function NameDisplayOption(): JSX.Element {
  const current = useSettingStore((s) => s.setting?.nameDisplay ?? 'login')
  const saveSettings = useSettingStore((s) => s.saveSettings)

  async function select(nameDisplay: NameDisplay): Promise<void> {
    try {
      await saveSettings({ nameDisplay })
    } catch (err) {
      toastError('표시 방식 저장 실패', err)
    }
  }

  return (
    <div className="mt-8 space-y-2">
      <h2 id="name-display-label" className="font-semibold">
        GitHub 사용자 표시
      </h2>
      <p className="text-sm text-muted-foreground">
        이름이 없는 사용자는 항상 username 으로 보입니다.
      </p>
      <div role="radiogroup" aria-labelledby="name-display-label" className="flex gap-2">
        {OPTIONS.map(({ value, label }) => (
          <Button
            key={value}
            type="button"
            role="radio"
            aria-checked={current === value}
            variant={current === value ? 'default' : 'outline'}
            size="sm"
            onClick={() => select(value)}
          >
            {label}
          </Button>
        ))}
      </div>
    </div>
  )
}
