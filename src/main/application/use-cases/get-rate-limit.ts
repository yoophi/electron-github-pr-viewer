import type { GitHubPort } from '../ports/github-port'
import type { RateLimit } from '../../domain/types'

export class GetRateLimit {
  constructor(private readonly githubPort: GitHubPort) {}

  execute(): RateLimit {
    return this.githubPort.getRateLimit()
  }
}
