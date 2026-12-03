export interface PullRequestCachePort {
  /** createdSince(ISO) 이후 생성된 PR 을 생성일 내림차순으로 */
  list(repository: string, createdSince: string): any[]
  upsert(repository: string, pulls: any[]): void
  /** PR id 별 본문. 목록에는 본문을 싣지 않는다 */
  bodies(ids: number[]): Record<number, string | null>
  /** syncedAt: 마지막 동기화에서 본 가장 최근 updated_at, etag: 증분 조회 첫 페이지의 ETag */
  getSyncState(repository: string): { syncedAt?: string; etag?: string }
  setSyncState(repository: string, syncedAt: string, etag?: string): void
}
