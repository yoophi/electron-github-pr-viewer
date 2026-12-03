import { useQueries, useQueryClient } from '@tanstack/react-query'
import type { PullRequest } from '../model/types'

export function usePullRequests(repositories: string[], accessToken?: string) {
  const queryClient = useQueryClient()
  return useQueries({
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
        // 캐시가 sqlite 에 있으니 페이지를 오가도 메모리에 남겨 IPC 재조회를 줄인다
        gcTime: 1000 * 60 * 10,
        enabled: !!accessToken
      }
    })
  })
}
