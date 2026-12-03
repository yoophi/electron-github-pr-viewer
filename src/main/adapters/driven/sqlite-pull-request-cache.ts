import Database from 'better-sqlite3'
import type { PullRequestCachePort } from '../../application/ports/pull-request-cache-port'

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
        PRIMARY KEY (repository, id)
      );
      CREATE INDEX IF NOT EXISTS pull_requests_created ON pull_requests (repository, created_at);
      CREATE TABLE IF NOT EXISTS sync_state (
        repository TEXT PRIMARY KEY,
        synced_at TEXT NOT NULL
      );
    `)
    this.stmts = {
      list: this.db.prepare<[string, string], { data: string }>(
        'SELECT data FROM pull_requests WHERE repository = ? AND created_at >= ? ORDER BY created_at DESC'
      ),
      upsert: this.db.prepare(
        `INSERT INTO pull_requests (repository, id, created_at, data) VALUES (?, ?, ?, ?)
         ON CONFLICT (repository, id) DO UPDATE SET created_at = excluded.created_at, data = excluded.data`
      ),
      getSyncedAt: this.db.prepare<[string], { synced_at: string }>(
        'SELECT synced_at FROM sync_state WHERE repository = ?'
      ),
      setSyncedAt: this.db.prepare(
        `INSERT INTO sync_state (repository, synced_at) VALUES (?, ?)
         ON CONFLICT (repository) DO UPDATE SET synced_at = excluded.synced_at`
      )
    }
    this.upsertMany = this.db.transaction((repository: string, pulls: any[]) => {
      for (const pull of pulls) {
        this.stmts.upsert.run(repository, pull.id, pull.created_at, JSON.stringify(pull))
      }
    })
  }

  list(repository: string, createdSince: string): any[] {
    return this.stmts.list.all(repository, createdSince).map((row) => JSON.parse(row.data))
  }

  upsert(repository: string, pulls: any[]): void {
    this.upsertMany(repository, pulls)
  }

  getSyncedAt(repository: string): string | undefined {
    return this.stmts.getSyncedAt.get(repository)?.synced_at
  }

  setSyncedAt(repository: string, syncedAt: string): void {
    this.stmts.setSyncedAt.run(repository, syncedAt)
  }
}
