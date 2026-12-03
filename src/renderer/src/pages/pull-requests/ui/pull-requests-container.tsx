import { Outlet, Link, useLocation } from 'react-router-dom'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/shared/ui/button'
import { Separator } from '@/shared/ui/separator'

export const PullRequestsContainerPage = () => {
  const location = useLocation()
  const isGroupByRepo = location.pathname.includes('group-by-repository')
  const queryClient = useQueryClient()
  const syncing = useIsFetching({ queryKey: ['pull-requests'] }) > 0

  return (
    <div>
      <h1 className="mb-4 text-3xl font-bold">Pull Requests</h1>
      <div className="flex gap-2 mb-4">
        <Button variant={isGroupByRepo ? 'ghost' : 'default'} size="sm" asChild>
          <Link to="./all">All</Link>
        </Button>
        <Button variant={isGroupByRepo ? 'default' : 'ghost'} size="sm" asChild>
          <Link to="./group-by-repository">Group by Repository</Link>
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="ml-auto"
          disabled={syncing}
          onClick={() => queryClient.invalidateQueries({ queryKey: ['pull-requests'] })}
        >
          <RefreshCw className={syncing ? 'animate-spin' : undefined} />
          GitHub 에서 새로고침
        </Button>
      </div>
      <Separator className="mb-4" />
      <Outlet />
    </div>
  )
}
