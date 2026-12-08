import type { RateLimit } from '../../domain/types'

export interface GitHubPort {
  listRepositories(accessToken: string, org: string): Promise<any[]>
  listPullRequests(
    accessToken: string,
    owner: string,
    repo: string,
    sort: 'created' | 'updated',
    /** 넘기면 조건부 요청 — 304 면 페이지 없이 끝난다 */
    etag?: string
  ): AsyncIterable<{ pulls: any[]; etag?: string }>
  /** PR 번호별 리뷰 결정(APPROVED, CHANGES_REQUESTED, REVIEW_REQUIRED, 없으면 null) */
  getReviewDecisions(
    accessToken: string,
    owner: string,
    repo: string,
    numbers: number[]
  ): Promise<Record<number, string | null>>
  /** 마지막 응답 헤더 기준 한도 상태 */
  getRateLimit(): RateLimit
}
