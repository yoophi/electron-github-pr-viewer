import { useIsFetching, useQuery, useQueryClient, type Query } from '@tanstack/react-query'

const RATE_LIMIT_KEY = ['github-rate-limit']
// 한도 조회 자체는 진행 표시에서 뺀다
const isDataQuery = (query: Query): boolean => query.queryKey[0] !== RATE_LIMIT_KEY[0]
/** 한도 초과로 쉬는 중이면 재개 시각(ms) */
const pausedUntil = (rateLimit?: { blockedUntil?: number }): number | undefined =>
  rateLimit?.blockedUntil && rateLimit.blockedUntil > Date.now()
    ? rateLimit.blockedUntil
    : undefined
const formatTime = (ms: number): string =>
  new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })

// 진행 중인 query 의 key 에서 대상(repo 이름, org)을 꺼내 보여주고, GitHub 남은 한도를 함께 보여준다.
export function FetchingIndicator(): JSX.Element | null {
  const count = useIsFetching({ predicate: isDataQuery }) // 진행 중 query 수가 바뀔 때 다시 렌더링
  const queryClient = useQueryClient()
  const { data: rateLimit } = useQuery({
    queryKey: RATE_LIMIT_KEY,
    queryFn: () => window.api.getRateLimit(),
    // 동기화 중엔 자주, 한도 초과로 쉬는 동안엔 재개 시각이 지났는지 가끔 확인한다
    refetchInterval: (query) => {
      if (count > 0) return 2000
      return pausedUntil(query.state.data) ? 30_000 : false
    }
  })
  const blockedUntil = pausedUntil(rateLimit)
  if (count === 0 && !blockedUntil) return null

  const targets = queryClient
    .getQueryCache()
    .findAll({ fetchStatus: 'fetching', predicate: isDataQuery })
    .map(({ queryKey: [kind, target] }) =>
      kind === 'repositories' ? `${target} 저장소 목록` : String(target)
    )

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 max-w-xs rounded-md border bg-background p-3 text-sm shadow-lg"
    >
      {blockedUntil && (
        <p className="font-medium text-destructive">
          GitHub 한도 초과 — {formatTime(blockedUntil)} 이후 다시 동기화합니다
        </p>
      )}
      {count > 0 && <p className="font-medium">불러오는 중… ({count})</p>}
      {rateLimit?.remaining !== undefined && (
        <p className="text-xs text-muted-foreground">
          GitHub 남은 한도 {rateLimit.remaining.toLocaleString()}/
          {rateLimit.limit?.toLocaleString()}
          {rateLimit.resetAt && ` · ${formatTime(rateLimit.resetAt)} 초기화`}
        </p>
      )}
      {targets.length > 0 && (
        <ul className="mt-1 max-h-40 overflow-auto text-muted-foreground">
          {targets.map((t) => (
            <li key={t} className="truncate">
              {t}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
