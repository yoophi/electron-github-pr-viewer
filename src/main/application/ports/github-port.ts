export interface GitHubPort {
  listRepositories(accessToken: string, org: string): Promise<any[]>
  listPullRequests(
    accessToken: string,
    owner: string,
    repo: string,
    sort: 'created' | 'updated'
  ): AsyncIterable<any[]>
}
