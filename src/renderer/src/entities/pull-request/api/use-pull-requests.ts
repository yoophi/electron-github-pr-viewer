import { useQueries, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import type { PullRequest } from '../model/types'

type Results = UseQueryResult<PullRequest[]>[]

/** combine 은 컴포넌트 밖에 정의한 함수를 넘겨야 결과가 캐시된다 */
export function usePullRequests<T = Results>(
  repositories: string[],
  accessToken?: string,
  combine?: (results: Results) => T
): T {
  const queryClient = useQueryClient()
  return useQueries({
    combine: combine as (results: Results) => T,
    queries: repositories.map((repository) => {
      const queryKey = ['pull-requests', repository]
      return {
        queryKey,
        queryFn: async (): Promise<PullRequest[]> => {
          // 로컬 캐시를 먼저 보여주고, GitHub 동기화에서 바뀐 게 있을 때만 교체한다
          let cached = queryClient.getQueryData<PullRequest[]>(queryKey)
          if (!cached) {
            cached = await window.api.getCachedPullRequests({ repository })
            if (cached.length > 0) queryClient.setQueryData(queryKey, cached)
          }
          return (
            (await window.api.getPullRequests({ accessToken: accessToken!, repository })) ?? cached
          )
        },
        // GitHub 한도(시간당 5,000회)를 아끼려고 10분 안에는 다시 동기화하지 않는다. 즉시 갱신은 새로고침 버튼으로
        staleTime: 1000 * 60 * 10,
        gcTime: 1000 * 60 * 10,
        enabled: !!accessToken
      }
    })
  })
}
