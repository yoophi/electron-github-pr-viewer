export interface PullRequestCachePort {
  /** createdSince(ISO) 이후 생성된 PR 을 생성일 내림차순으로 */
  list(repository: string, createdSince: string): any[]
  upsert(repository: string, pulls: any[]): void
  /** 마지막 동기화에서 본 가장 최근 updated_at */
  getSyncedAt(repository: string): string | undefined
  setSyncedAt(repository: string, syncedAt: string): void
}
