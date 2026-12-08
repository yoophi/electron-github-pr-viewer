import dayjs from 'dayjs'
import type { GitHubPort } from '../ports/github-port'
import type { PullRequestCachePort } from '../ports/pull-request-cache-port'
import type { GetPullRequestsParams } from '../../domain/types'

// GitHub 과 같은 형식(초 단위, Z)으로 맞춰 문자열 비교가 되게 한다
const oneYearAgo = (): string =>
  dayjs()
    .subtract(1, 'year')
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')

export class GetPullRequests {
  constructor(
    private readonly githubPort: GitHubPort,
    private readonly cache: PullRequestCachePort
  ) {}

  /** GitHub 호출 없이 로컬 캐시만 */
  cached(repository: string): any[] {
    return this.cache.list(repository, oneYearAgo())
  }

  bodies(ids: number[]): Record<number, string | null> {
    return this.cache.bodies(ids)
  }

  reviewDecisions({
    accessToken,
    repository,
    numbers
  }: GetPullRequestsParams & { numbers: number[] }): Promise<Record<number, string | null>> {
    const [owner, repo] = repository.split('/')
    return this.githubPort.getReviewDecisions(accessToken, owner, repo, numbers)
  }

  /**
   * 첫 동기화는 생성일 기준 1년치를 받는다.
   * 이후엔 updated 내림차순으로 받아 마지막 동기화 시점보다 오래된 PR 이 나오면 멈춘다 —
   * 오래된 PR 은 거의 바뀌지 않으므로 보통 repo 당 요청 1번으로 끝난다.
   * 바뀐 PR 이 없거나 한도 초과로 쉬는 중이면 null 을 돌려 호출자가 가진 캐시를 그대로 쓰게 한다.
   */
  async execute({ accessToken, repository }: GetPullRequestsParams): Promise<any[] | null> {
    const { blockedUntil } = this.githubPort.getRateLimit()
    if (blockedUntil && blockedUntil > Date.now()) return null

    const [owner, repo] = repository.split('/')
    const since = oneYearAgo()
    const { syncedAt, etag } = this.cache.getSyncState(repository)
    let latest = syncedAt
    let changed = false
    let firstPageEtag: string | undefined

    // 증분 조회는 요청이 매번 같으므로 첫 페이지 ETag 로 조건부 요청한다 — 304 면 페이지 없이 끝난다.
    // 첫 동기화(created 정렬)의 ETag 는 URL 이 달라 다음에 안 맞을 뿐이라 따로 거르지 않는다
    const sort = syncedAt ? 'updated' : 'created'
    for await (const { pulls, etag: pageEtag } of this.githubPort.listPullRequests(
      accessToken,
      owner,
      repo,
      sort,
      etag
    )) {
      firstPageEtag ??= pageEtag
      const fresh = pulls.filter((p) =>
        syncedAt ? p.updated_at >= syncedAt : p.created_at >= since
      )
      this.cache.upsert(repository, fresh)
      // >= 로 받아 경계의 PR 은 늘 다시 오므로, 변경 판단은 마지막 동기화 이후(>)만 본다
      changed ||= fresh.some((p) => !syncedAt || p.updated_at > syncedAt)
      for (const p of fresh) if (!latest || p.updated_at > latest) latest = p.updated_at
      if (fresh.length < pulls.length) break
    }
    // 끝까지 성공했을 때만 기록한다 — 중간에 실패하면 다음에 같은 범위를 다시 받는다
    // 304 처럼 아무것도 안 바뀌었으면 쓰지 않는다
    if (latest && (changed || firstPageEtag)) {
      this.cache.setSyncState(repository, latest, firstPageEtag ?? etag)
    }

    return changed ? this.cached(repository) : null
  }
}
