import Database from 'better-sqlite3'
import type { PullRequestCachePort } from '../../application/ports/pull-request-cache-port'

// 화면이 쓰는 필드만 남긴다(GitHub 원본은 건당 약 21KB, 대부분 head/base 저장소 정보). body 는 따로 저장
const slim = ({ id, title, html_url, state, created_at, updated_at, user, labels, base }: any) => ({
  id,
  title,
  html_url,
  state,
  created_at,
  updated_at,
  user: { id: user?.id, login: user?.login, avatar_url: user?.avatar_url },
  labels: labels.map(({ id, name, color }: any) => ({ id, name, color })),
  base: { ref: base.ref, repo: { full_name: base.repo?.full_name } }
})

// slim() 과 같은 모양으로 기존 행을 바꾸는 SQL
const SLIM_EXISTING_ROWS = `
  UPDATE pull_requests SET body = json_extract(data, '$.body'), data = json_object(
    'id', json_extract(data, '$.id'),
    'title', json_extract(data, '$.title'),
    'html_url', json_extract(data, '$.html_url'),
    'state', json_extract(data, '$.state'),
    'created_at', json_extract(data, '$.created_at'),
    'updated_at', json_extract(data, '$.updated_at'),
    'user', json_object(
      'id', json_extract(data, '$.user.id'),
      'login', json_extract(data, '$.user.login'),
      'avatar_url', json_extract(data, '$.user.avatar_url')),
    'labels', (SELECT json_group_array(json_object(
      'id', json_extract(value, '$.id'),
      'name', json_extract(value, '$.name'),
      'color', json_extract(value, '$.color'))) FROM json_each(data, '$.labels')),
    'base', json_object(
      'ref', json_extract(data, '$.base.ref'),
      'repo', json_object('full_name', json_extract(data, '$.base.repo.full_name'))))`

// shortcut: repository 만으로 캐시를 나눈다(토큰별 권한 차이 무시), 여러 계정을 쓰게 되면 키에 계정을 추가
export class SqlitePullRequestCache implements PullRequestCachePort {
  private readonly db: Database.Database
  private readonly stmts
  private readonly upsertMany: (repository: string, pulls: any[]) => void

  constructor(filePath: string) {
    this.db = new Database(filePath)
    this.db.pragma('journal_mode = WAL')
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS pull_requests (
        repository TEXT NOT NULL,
        id INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        data TEXT NOT NULL,
        body TEXT,
        PRIMARY KEY (repository, id)
      );
      CREATE INDEX IF NOT EXISTS pull_requests_created ON pull_requests (repository, created_at);
      CREATE INDEX IF NOT EXISTS pull_requests_id ON pull_requests (id);
      CREATE TABLE IF NOT EXISTS sync_state (
        repository TEXT PRIMARY KEY,
        synced_at TEXT NOT NULL,
        etag TEXT
      );
    `)
    // etag 열이 생기기 전에 만든 DB 를 위한 마이그레이션
    const columns = this.db.pragma('table_info(sync_state)') as { name: string }[]
    if (!columns.some((c) => c.name === 'etag')) {
      this.db.exec('ALTER TABLE sync_state ADD COLUMN etag TEXT')
    }
    // body 열이 생기기 전 DB 는 GitHub 원본 JSON 을 통째로 갖고 있으므로, 한 번 줄이고 파일 크기도 줄인다
    const prColumns = this.db.pragma('table_info(pull_requests)') as { name: string }[]
    if (!prColumns.some((c) => c.name === 'body')) {
      this.db.transaction(() => {
        this.db.exec('ALTER TABLE pull_requests ADD COLUMN body TEXT')
        this.db.exec(SLIM_EXISTING_ROWS)
      })()
      this.db.exec('VACUUM')
    }
    this.stmts = {
      list: this.db.prepare<[string, string], { data: string }>(
        'SELECT data FROM pull_requests WHERE repository = ? AND created_at >= ? ORDER BY created_at DESC'
      ),
      upsert: this.db.prepare(
        `INSERT INTO pull_requests (repository, id, created_at, data, body) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (repository, id) DO UPDATE SET
           created_at = excluded.created_at, data = excluded.data, body = excluded.body`
      ),
      bodies: this.db.prepare<[string], { id: number; body: string | null }>(
        'SELECT id, body FROM pull_requests WHERE id IN (SELECT value FROM json_each(?))'
      ),
      getSyncState: this.db.prepare<[string], { synced_at: string; etag: string | null }>(
        'SELECT synced_at, etag FROM sync_state WHERE repository = ?'
      ),
      setSyncState: this.db.prepare(
        `INSERT INTO sync_state (repository, synced_at, etag) VALUES (?, ?, ?)
         ON CONFLICT (repository) DO UPDATE SET synced_at = excluded.synced_at, etag = excluded.etag`
      )
    }
    this.upsertMany = this.db.transaction((repository: string, pulls: any[]) => {
      for (const pull of pulls) {
        this.stmts.upsert.run(
          repository,
          pull.id,
          pull.created_at,
          JSON.stringify(slim(pull)),
          pull.body ?? null
        )
      }
    })
  }

  list(repository: string, createdSince: string): any[] {
    return this.stmts.list.all(repository, createdSince).map((row) => JSON.parse(row.data))
  }

  upsert(repository: string, pulls: any[]): void {
    this.upsertMany(repository, pulls)
  }

  bodies(ids: number[]): Record<number, string | null> {
    const rows = this.stmts.bodies.all(JSON.stringify(ids))
    return Object.fromEntries(rows.map((r) => [r.id, r.body]))
  }

  getSyncState(repository: string): { syncedAt?: string; etag?: string } {
    const row = this.stmts.getSyncState.get(repository)
    return { syncedAt: row?.synced_at, etag: row?.etag ?? undefined }
  }

  setSyncState(repository: string, syncedAt: string, etag?: string): void {
    this.stmts.setSyncState.run(repository, syncedAt, etag ?? null)
  }
}
