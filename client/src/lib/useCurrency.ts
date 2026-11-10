import { useMeQuery } from '@/api/endpoints'

/** The signed-in user's display currency (amounts are never converted). */
export function useCurrency(): string {
  const { data } = useMeQuery()
  return data?.currency ?? 'USD'
}
