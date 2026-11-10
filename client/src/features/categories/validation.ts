/** Mirrors the server rule: 1-40 characters after trimming. */
export function validateCategoryName(name: string): string | undefined {
  const trimmed = name.trim()
  if (!trimmed) return 'Enter a name'
  if (trimmed.length > 40) return 'Name must not exceed 40 characters'
  return undefined
}
