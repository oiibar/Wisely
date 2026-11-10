import { useEffect } from 'react'

/** Sets document.title as "<page> · Wisely" (announced by screen readers on navigation). */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · Wisely` : 'Wisely: personal budget manager'
  }, [title])
}
