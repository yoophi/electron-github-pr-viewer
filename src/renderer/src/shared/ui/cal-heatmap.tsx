// @ts-nocheck
import CalHeatmap from 'cal-heatmap'
import 'cal-heatmap/cal-heatmap.css'
import { useEffect, useRef } from 'react'

type CalProps = {
  data: {
    date: string
    value: number
  }[]
  startDate?: Date
  endDate?: Date
}
export function Cal({ data, startDate, endDate }: CalProps) {
  const calRef = useRef<HTMLDivElement>()
  const calHeatmapRef = useRef<any>()

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!calRef.current) {
        return
      }
      calRef.current.innerHTML = ''

      const cal = new CalHeatmap()
      // 고정 [0..5] 면 저장소가 많을 때 전부 최진색이 된다 — PR 있는 날의 90 백분위를 상한으로(최소 5)
      const values = data.map((d) => d.value).sort((x, y) => x - y)
      const upper = Math.max(5, values[Math.floor((values.length - 1) * 0.9)] ?? 0)

      await cal.paint(
        {
          itemSelector: calRef.current,
          animationDuration: 0,
          theme: 'light',
          date: { start: startDate ?? new Date(new Date().setFullYear(new Date().getFullYear() - 1)) },
          data: {
            source: data,
            x: 'date',
            y: 'value'
          },
          range: 12,
          scale: {
            color: {
              type: 'quantize',
              scheme: 'Greens',
              domain: [0, upper]
            }
          },
          domain: {
            type: 'month'
          },
          subDomain: { type: 'day' }
        },
        []
      )
      // 그리는 사이 언마운트·재실행됐으면 바로 정리한다
      if (cancelled) {
        cal.destroy()
        return
      }
      calHeatmapRef.current = cal

      const chElements = calRef.current.querySelectorAll('svg.ch-container')
      Array.from(chElements).forEach((svg, index) => {
        if (index > 0) {
          svg.remove()
        }
      })
    })()
    // CalHeatmap 인스턴스는 직접 정리하지 않으면 남는다(히트맵을 자주 붙였다 떼면 메모리가 샌다)
    return () => {
      cancelled = true
      calHeatmapRef.current?.destroy()
      calHeatmapRef.current = undefined
    }
  }, [data, startDate, endDate])

  return <div ref={calRef}></div>
}
