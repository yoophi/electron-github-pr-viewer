import { GithubUserName, useSettingStore } from '@/entities/settings'
import { usePullRequests } from '@/entities/pull-request'
import {
  flattenQueryResults,
  aggregateUserStats,
  aggregateByRepository,
  aggregateByDate,
  aggregateContributors,
  toChartData,
  PrContributionChart,
  PrUserFilter
} from '@/features/pr-analysis'
import { useDateRange, DatePresetButtons, DateRangePicker } from '@/features/pr-date-filter'
import { cn } from '@/shared/lib/utils'
import { Cal } from '@/shared/ui/cal-heatmap'
import { RepoHeatmap } from '@/shared/ui/repo-heatmap'
import { Separator } from '@/shared/ui/separator'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'
import { useCallback, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'
import type { PullRequest } from '@/entities/pull-request'
import { toastError } from '@/shared/hooks/use-toast'

import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs'
import { Download, Link } from 'lucide-react'

// pullRequests 는 이미 최신순으로 정렬돼 있어야 한다. 본문은 목록에 없어서 따로 받는다
function pullRequestsToMarkdown(
  sorted: PullRequest[],
  bodies: Record<number, string | null>
): string {
  const lines: string[] = [
    `# Pull Requests Export`,
    '',
    `> Exported at ${new Date().toISOString()}`,
    `> Total: ${sorted.length} PRs`,
    '',
    '---',
    ''
  ]

  for (const pr of sorted) {
    const state = pr.state === 'open' ? '🟢 Open' : '🟣 Closed'
    const labels = pr.labels.map((l) => `\`${l.name}\``).join(' ')

    lines.push(`## ${pr.title}`)
    lines.push('')
    lines.push(`| | |`)
    lines.push(`|---|---|`)
    lines.push(`| **Repository** | ${pr.base.repo.full_name} |`)
    lines.push(`| **Branch** | ${pr.base.ref} |`)
    lines.push(`| **State** | ${state} |`)
    lines.push(`| **Author** | ${pr.user.login} |`)
    lines.push(`| **Created** | ${pr.created_at} |`)
    lines.push(`| **Updated** | ${pr.updated_at} |`)
    if (labels) {
      lines.push(`| **Labels** | ${labels} |`)
    }
    lines.push(`| **URL** | ${pr.html_url} |`)
    lines.push('')

    const body = bodies[pr.id]
    if (body) {
      lines.push(`### Description`)
      lines.push('')
      lines.push(body)
      lines.push('')
    }

    lines.push('---')
    lines.push('')
  }

  return lines.join('\n')
}

const PAGE_SIZE = 100

const REVIEW_BADGE: Record<
  string,
  { label: string; variant: 'default' | 'destructive' | 'outline' }
> = {
  APPROVED: { label: 'approved', variant: 'default' },
  CHANGES_REQUESTED: { label: 'changes requested', variant: 'destructive' },
  REVIEW_REQUIRED: { label: 'review required', variant: 'outline' }
}

// 최신순 PR 을 100건씩 prev/next 로 넘겨 본다. 저장소·사용자가 바뀌면 key 로 첫 페이지부터 다시 시작한다
function PullRequestPages({
  pulls,
  repository,
  accessToken
}: {
  pulls: PullRequest[]
  repository: string
  accessToken: string
}): JSX.Element {
  const [page, setPage] = useState(0)
  const pageCount = Math.max(1, Math.ceil(pulls.length / PAGE_SIZE))
  const start = page * PAGE_SIZE
  const visible = pulls.slice(start, start + PAGE_SIZE)
  // 캐시한 목록에는 리뷰 결정이 없어서 보이는 페이지만 GitHub 에 묻는다(번호는 html_url 끝)
  const numbers = visible.map((pull) => Number(pull.html_url.split('/').pop()))
  const { data: reviews } = useQuery({
    queryKey: ['review-decisions', repository, numbers.join(',')],
    queryFn: () => window.api.getReviewDecisions({ accessToken, repository, numbers }),
    staleTime: 1000 * 60 * 10,
    enabled: numbers.length > 0
  })
  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center gap-2 text-sm">
        <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
          prev
        </Button>
        <span className="text-muted-foreground">
          {pulls.length === 0 ? 0 : start + 1}–{Math.min(start + PAGE_SIZE, pulls.length)} /{' '}
          {pulls.length}
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={page >= pageCount - 1}
          onClick={() => setPage(page + 1)}
        >
          next
        </Button>
      </div>
      <ul className="divide-y text-sm">
        {visible.map((pull, i) => {
          const review = REVIEW_BADGE[reviews?.[numbers[i]] ?? '']
          return (
            <li key={pull.id} className="flex items-center gap-1 py-1">
              <Badge variant={pull.state === 'open' ? 'default' : 'secondary'} className="shrink-0">
                {pull.state}
              </Badge>
              {review && (
                <Badge variant={review.variant} className="shrink-0">
                  {review.label}
                </Badge>
              )}
              <a
                href={pull.html_url}
                target="_blank"
                rel="noreferrer"
                className={cn('min-w-0 truncate hover:underline', {
                  'text-muted-foreground': pull.state === 'closed'
                })}
              >
                {pull.title}
              </a>
              {pull.labels.map((label) => (
                <Badge
                  key={label.id}
                  variant="outline"
                  className="shrink-0 text-xs font-normal"
                  style={{ borderColor: `#${label.color}` }}
                >
                  {label.name}
                </Badge>
              ))}
              <span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground">
                <GithubUserName user={pull.user} /> &middot;{' '}
                {dayjs(pull.created_at).format('YYYY-MM-DD HH:mm')}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export const PullRequestsAllPage = () => {
  const { setting } = useSettingStore((state) => state)
  const [userFilter, setUserFilter] = useState<string | null>(null)
  const [repositoryFilter, setRepositoryFilter] = useState<string | null>(null)
  const { dateRange, activePreset, selectPreset, setCustomRange } = useDateRange()

  // combine 결과는 쿼리 결과가 바뀔 때만 다시 계산돼, 필터를 바꿀 때 전체 PR 을 다시 펼치지 않는다
  const queryStatus = usePullRequests(
    setting?.repositories ?? [],
    setting?.accessToken,
    flattenQueryResults
  )
  const { pullRequests: allPullRequests } = queryStatus

  const fromDate = dateRange.from.toLocaleDateString('sv-SE')
  const toDate = dateRange.to.toLocaleDateString('sv-SE')
  const pullRequests = useMemo(() => {
    return allPullRequests.filter((pr) => {
      // pr.created_at은 UTC ISO 문자열 — UTC 날짜 기준으로 비교 (GitHub UI 표시 기준)
      const createdDate = pr.created_at.slice(0, 10) // "2025-12-31T15:00:00Z" → "2025-12-31"
      return createdDate >= fromDate && createdDate <= toDate
    })
  }, [allPullRequests, fromDate, toDate])

  const users = useMemo(() => aggregateUserStats(pullRequests), [pullRequests])
  const userIds = useMemo(
    () => Object.fromEntries(pullRequests.map((pull) => [pull.user.login, pull.user.id])),
    [pullRequests]
  )

  const filteredPullRequests = useMemo(
    () =>
      userFilter ? pullRequests.filter((pull) => pull.user.login === userFilter) : pullRequests,
    [pullRequests, userFilter]
  )

  const repositoryPrCount = useMemo(
    () => aggregateByRepository(filteredPullRequests),
    [filteredPullRequests]
  )

  const filteredByRepo = useMemo(
    () =>
      repositoryFilter
        ? filteredPullRequests.filter((pr) => pr.base.repo.full_name === repositoryFilter)
        : filteredPullRequests,
    [filteredPullRequests, repositoryFilter]
  )

  const heatmapData = useMemo(() => aggregateByDate(filteredByRepo), [filteredByRepo])
  // 상세보기의 작성자 목록은 사용자 필터와 상관없이 그 저장소의 모든 작성자를 보여준다
  const repositoryPulls = useMemo(
    () => pullRequests.filter((pr) => pr.base.repo.full_name === repositoryFilter),
    [pullRequests, repositoryFilter]
  )
  const repositoryUsers = useMemo(() => aggregateUserStats(repositoryPulls), [repositoryPulls])
  const repositoryUserChart = useMemo(
    () => toChartData(aggregateContributors(repositoryPulls, 'user')),
    [repositoryPulls]
  )
  const sortedPullRequests = useMemo(
    () => [...filteredByRepo].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    [filteredByRepo]
  )
  const contributorsByUser = useMemo(
    () => aggregateContributors(filteredByRepo, 'user'),
    [filteredByRepo]
  )
  const contributorsByRepo = useMemo(
    () => aggregateContributors(filteredPullRequests, 'repository'),
    [filteredPullRequests]
  )

  const chartData = useMemo(
    () => (userFilter ? toChartData(contributorsByRepo) : toChartData(contributorsByUser)),
    [userFilter, contributorsByRepo, contributorsByUser]
  )

  const handleExportMarkdown = useCallback(async () => {
    try {
      const bodies = await window.api.getPullRequestBodies({
        ids: sortedPullRequests.map((pr) => pr.id)
      })
      await window.api.saveFile({
        content: pullRequestsToMarkdown(sortedPullRequests, bodies),
        defaultFileName: `pull-requests_${fromDate}_${toDate}.md`
      })
    } catch (err) {
      toastError('내보내기 실패', err)
    }
  }, [sortedPullRequests, fromDate, toDate])

  if (!setting) {
    return <>setting not found</>
  }

  return (
    <div>
      <div className="mb-4 space-y-3">
        <DatePresetButtons activePreset={activePreset} onSelect={selectPreset} />
        <DateRangePicker dateRange={dateRange} onChange={setCustomRange} />
      </div>

      <Separator className="mb-4" />

      {(queryStatus.loadingCount > 0 || queryStatus.errorCount > 0) && (
        <div className="flex gap-2 mb-4">
          {queryStatus.loadingCount > 0 && (
            <Badge variant="outline">
              loading: {queryStatus.loadingCount}/{queryStatus.totalQueries}
            </Badge>
          )}
          {queryStatus.errorCount > 0 && (
            <Badge variant="destructive">
              failed: {queryStatus.errorCount}/{queryStatus.totalQueries}
            </Badge>
          )}
          <Badge variant="secondary">
            loaded: {queryStatus.successCount}/{queryStatus.totalQueries}
          </Badge>
        </div>
      )}

      <div className="flex flex-wrap">
        <Card className="mb-2 mr-2">
          <CardHeader>
            <CardTitle>All Repositories</CardTitle>
            <CardDescription>TOTAL PULL Requests: {filteredPullRequests.length}</CardDescription>
          </CardHeader>
          <CardContent>
            <Cal data={heatmapData} startDate={dateRange.from} endDate={dateRange.to} />
          </CardContent>
        </Card>
      </div>

      <PrUserFilter
        users={users}
        userIds={userIds}
        activeUser={userFilter}
        onSelectUser={(username) => {
          setUserFilter(username)
          setRepositoryFilter(null)
        }}
        onReset={() => {
          setUserFilter(null)
          setRepositoryFilter(null)
        }}
      />

      <div>TOTAL: {filteredPullRequests.length}</div>
      {userFilter && <div>USER_FILTER: {userFilter}</div>}

      <PrContributionChart data={chartData} label="Pull Requests" />

      <Sheet open={!!repositoryFilter} onOpenChange={(open) => !open && setRepositoryFilter(null)}>
        <SheetContent className="w-[95vw] overflow-y-auto sm:max-w-none">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-1">
              {repositoryFilter}
              <Button variant="ghost" size="sm" className="w-6 h-6 p-0" asChild>
                <a href={`https://github.com/${repositoryFilter}`} target="_blank" rel="noreferrer">
                  <Link size={12} />
                </a>
              </Button>
            </SheetTitle>
            <SheetDescription>
              {fromDate} ~ {toDate} · PULL Requests: {filteredByRepo.length}
              {userFilter && (
                <>
                  {' · '}
                  <GithubUserName user={{ id: userIds[userFilter], login: userFilter }} />
                </>
              )}
            </SheetDescription>
          </SheetHeader>
          {/* 12개월 히트맵은 창이 좁으면 넘치므로 이 영역만 가로로 스크롤한다 */}
          <div className="my-4 overflow-x-auto">
            <Cal data={heatmapData} startDate={dateRange.from} endDate={dateRange.to} />
          </div>
          <PrContributionChart data={repositoryUserChart} label="Pull Requests" />
          <PrUserFilter
            users={repositoryUsers}
            userIds={userIds}
            activeUser={userFilter}
            onSelectUser={setUserFilter}
            onReset={() => setUserFilter(null)}
          />
          {/* 상세가 열려 있으면 sortedPullRequests 는 이 저장소(+사용자 필터)의 최신순 PR 이다 */}
          {repositoryFilter && (
            <PullRequestPages
              key={`${repositoryFilter}|${userFilter}`}
              pulls={sortedPullRequests}
              repository={repositoryFilter}
              accessToken={setting.accessToken}
            />
          )}
        </SheetContent>
      </Sheet>

      <Tabs defaultValue="repositories" className="w-full">
        <div className="flex items-center gap-2">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="repositories">Repositories</TabsTrigger>
            <TabsTrigger value="pull-requests">Pull Requests</TabsTrigger>
          </TabsList>
          <Button variant="outline" size="sm" className="shrink-0" onClick={handleExportMarkdown}>
            <Download size={14} className="mr-1" />
            내보내기 ({filteredByRepo.length})
          </Button>
        </div>
        <TabsContent value="repositories">
          <div className="flex flex-wrap">
            {[...repositoryPrCount.keys()].map((repo) => (
              <Card key={repo} className="mb-2 mr-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-1">
                    <Button
                      variant="link"
                      className="h-auto p-0 text-base"
                      onClick={() => setRepositoryFilter(repo)}
                    >
                      {repo}
                    </Button>
                    <Button variant="ghost" size="sm" className="w-6 h-6 p-0" asChild>
                      <a href={`https://github.com/${repo}`} target="_blank" rel="noreferrer">
                        <Link size={10} />
                      </a>
                    </Button>
                  </CardTitle>
                  <CardDescription>PULL Requests: ({repositoryPrCount.get(repo)})</CardDescription>
                </CardHeader>
                <CardContent>
                  <RepoHeatmap
                    data={pullRequests}
                    repository={repo}
                    userIds={userFilter ? [userFilter] : []}
                    startDate={dateRange.from}
                    endDate={dateRange.to}
                  />
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="pull-requests">
          <div className="space-y-2">
            {sortedPullRequests.map((pull) => (
              <Card key={pull.id} className={cn({ 'opacity-60': pull.state === 'closed' })}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardDescription>
                      {pull.base.repo.full_name} &middot; {pull.base.ref}
                    </CardDescription>
                    <Badge variant={pull.state === 'open' ? 'default' : 'secondary'}>
                      {pull.state}
                    </Badge>
                  </div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Button variant="ghost" size="sm" className="w-6 h-6 p-0 shrink-0" asChild>
                      <a href={pull.html_url} target="_blank" rel="noreferrer">
                        <Link size={12} />
                      </a>
                    </Button>
                    <span className="truncate">{pull.title}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="flex flex-wrap items-center gap-1">
                    {pull.labels.map((label) => (
                      <Badge key={label.id} variant="outline" className="text-xs">
                        {label.name}
                      </Badge>
                    ))}
                    <span className="ml-auto text-xs text-muted-foreground">
                      <GithubUserName user={pull.user} /> &middot; {pull.created_at}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
