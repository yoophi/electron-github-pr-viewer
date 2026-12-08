import dayjs from 'dayjs'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Cal } from './cal-heatmap'
import type { PullRequest } from '@/entities/pull-request'

type RepoHeatmapProps = {
  data?: PullRequest[]
  userIds?: string[]
  repository?: string
  startDate?: Date
  endDate?: Date
}

export const RepoHeatmap = ({
  data,
  userIds,
  repository,
  startDate,
  endDate
}: RepoHeatmapProps): JSX.Element | string => {
  // 부모가 다시 그려질 때마다 새 배열을 넘기면 Cal 이 매번 다시 칠한다(저장소 수만큼) — 입력이 같으면 같은 배열을 쓴다
  const userKey = userIds?.join('\n') ?? ''
  const heatmapData = useMemo(() => {
    const users = userKey ? userKey.split('\n') : []
    const counts = new Map<string, number>()
    for (const pull of data ?? []) {
      if (pull.base?.repo?.full_name !== repository) continue
      if (users.length > 0 && !users.includes(pull.user.login)) continue
      const date = dayjs(pull.created_at).format('YYYY-MM-DDT00:00:00')
      counts.set(date, (counts.get(date) || 0) + 1)
    }
    return [...counts].map(([date, value]) => ({ date, value }))
  }, [data, repository, userKey])

  // 저장소 수만큼 히트맵을 모두 그리면 DOM 이 10만 노드를 넘어 모달 열기 같은 스타일 재계산이 초 단위가 된다.
  // 화면 근처에 있을 때만 그리고, 멀어지면 같은 높이의 빈 칸으로 둔다
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      rootMargin: '400px'
    })
    observer.observe(ref.current!)
    return (): void => observer.disconnect()
  }, [])

  if (data === undefined) {
    return 'data is empty'
  }
  return (
    <div ref={ref} className="min-h-[107px]">
      {near && <Cal data={heatmapData} startDate={startDate} endDate={endDate} />}
    </div>
  )
}
