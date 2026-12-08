import type { Octokit } from 'octokit'
import type { GitHubPort } from '../../application/ports/github-port'
import type { RateLimit } from '../../domain/types'

const API_VERSION = '2022-11-28'
const MAX_WAIT_SECONDS = 60

// shortcut: 한도 상태를 토큰 구분 없이 하나로 둔다, 여러 토큰을 쓰게 되면 토큰별로 나눈다
export class OctokitGitHubRepository implements GitHubPort {
  private readonly clients = new Map<string, Promise<Octokit>>()
  private rateLimit: RateLimit = {}

  getRateLimit(): RateLimit {
    return { ...this.rateLimit }
  }

  async listRepositories(accessToken: string, org: string): Promise<any[]> {
    const octokit = await this.client(accessToken)
    const iterator = octokit.paginate.iterator(octokit.rest.repos.listForOrg, {
      org,
      per_page: 100,
      headers: { 'X-GitHub-Api-Version': API_VERSION }
    })

    const result: any[] = []
    for await (const { data: repos } of iterator) {
      for (const repo of repos) {
        result.push(repo)
      }
    }
    return result
  }

  async *listPullRequests(
    accessToken: string,
    owner: string,
    repo: string,
    sort: 'created' | 'updated',
    etag?: string
  ): AsyncIterable<{ pulls: any[]; etag?: string }> {
    const octokit = await this.client(accessToken)
    const iterator = octokit.paginate.iterator(octokit.rest.pulls.list, {
      owner,
      repo,
      per_page: 100,
      state: 'all',
      sort,
      direction: 'desc',
      // 304 는 시간당 한도에 집계되지 않는다. 다음 페이지엔 etag 가 안 맞아 그냥 200 이 온다
      headers: { 'X-GitHub-Api-Version': API_VERSION, ...(etag && { 'if-none-match': etag }) }
    })

    try {
      for await (const { data: pulls, headers } of iterator) {
        yield { pulls, etag: headers.etag }
      }
    } catch (error: any) {
      if (error.status !== 304) throw error
    }
  }

  // REST 목록에는 리뷰 결정이 없어서, 여러 PR 을 GraphQL 별칭으로 묶어 한 번에 묻는다
  async getReviewDecisions(
    accessToken: string,
    owner: string,
    repo: string,
    numbers: number[]
  ): Promise<Record<number, string | null>> {
    // 번호는 쿼리 문자열에 들어가므로 정수만 받는다
    const valid = numbers.filter((n) => Number.isSafeInteger(n) && n > 0)
    if (valid.length === 0) return {}
    const octokit = await this.client(accessToken)
    const fields = valid.map((n) => `pr${n}: pullRequest(number: ${n}) { reviewDecision }`)
    const data: any = await octokit.graphql(
      `query($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { ${fields.join(' ')} } }`,
      { owner, repo }
    )
    return Object.fromEntries(
      valid.map((n) => [n, data.repository[`pr${n}`]?.reviewDecision ?? null])
    )
  }

  private client(accessToken: string): Promise<Octokit> {
    let client = this.clients.get(accessToken)
    if (!client) {
      client = this.createClient(accessToken)
      this.clients.set(accessToken, client)
    }
    return client
  }

  private async createClient(accessToken: string): Promise<Octokit> {
    const { Octokit } = await import('octokit')
    // 한도 초과 판별·대기 시간 계산은 throttling 플러그인에 맡긴다.
    // 짧게 기다리면 되면 한 번 재시도하고, 오래 기다려야 하면 실패시키고 그때까지 쉰다
    const onLimit = (retryAfter: number, options: any): boolean => {
      if (retryAfter <= MAX_WAIT_SECONDS && options.request.retryCount === 0) return true
      this.rateLimit.blockedUntil = Date.now() + retryAfter * 1000
      return false
    }
    const octokit = new Octokit({
      auth: accessToken,
      throttle: { onRateLimit: onLimit, onSecondaryRateLimit: onLimit }
    })
    octokit.hook.after('request', (response) => this.track(response.headers))
    return octokit
  }

  private track(headers: Record<string, any>): void {
    if (headers['x-ratelimit-remaining'] === undefined) return
    this.rateLimit.limit = Number(headers['x-ratelimit-limit'])
    this.rateLimit.remaining = Number(headers['x-ratelimit-remaining'])
    this.rateLimit.resetAt = Number(headers['x-ratelimit-reset']) * 1000
  }
}
