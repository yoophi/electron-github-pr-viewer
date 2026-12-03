import { PropsWithChildren } from 'react'

import {
  QueryCache,
  QueryClient,
  QueryClientProvider as TanStackQueryClientProvider
} from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { toast } from '@/shared/hooks/use-toast'

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) =>
      toast({ variant: 'destructive', title: 'API 호출 실패', description: error.message })
  }),
  defaultOptions: {
    queries: {
      retry: 0,
      refetchOnWindowFocus: false,
      refetchOnMount: true,
      staleTime: 1000,
      gcTime: 1000
    },
    mutations: {
      retry: 0
    }
  }
})

export const QueryClientProvider = ({ children }: PropsWithChildren) => {
  return (
    <TanStackQueryClientProvider client={queryClient}>
      {children}
      <ReactQueryDevtools initialIsOpen={false} />
    </TanStackQueryClientProvider>
  )
}
