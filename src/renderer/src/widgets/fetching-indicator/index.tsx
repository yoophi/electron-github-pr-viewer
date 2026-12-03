import { useIsFetching, useQueryClient } from '@tanstack/react-query'

// 진행 중인 query 의 key 에서 대상(repo 이름, org)을 꺼내 보여준다.
export function FetchingIndicator(): JSX.Element | null {
  const count = useIsFetching() // 진행 중 query 수가 바뀔 때 다시 렌더링
  const queryClient = useQueryClient()
  if (count === 0) return null

  const targets = queryClient
    .getQueryCache()
    .findAll({ fetchStatus: 'fetching' })
    .map(({ queryKey: [kind, target] }) =>
      kind === 'repositories' ? `${target} 저장소 목록` : String(target)
    )

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 max-w-xs rounded-md border bg-background p-3 text-sm shadow-lg"
    >
      <p className="font-medium">불러오는 중… ({count})</p>
      <ul className="mt-1 max-h-40 overflow-auto text-muted-foreground">
        {targets.map((t) => (
          <li key={t} className="truncate">
            {t}
          </li>
        ))}
      </ul>
    </div>
  )
}
