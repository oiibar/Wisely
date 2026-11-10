/** Client-side checks mirror the API rules for fast feedback; the API remains the authority. */

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const USERNAME_PATTERN = /^[A-Za-z0-9_.-]{3,20}$/

export function validateEmail(email: string): string | undefined {
  if (!email.trim()) return 'Enter your e-mail address'
  if (!EMAIL_PATTERN.test(email.trim())) return 'Enter a valid e-mail address'
}

export function validateUsername(username: string): string | undefined {
  if (!USERNAME_PATTERN.test(username.trim())) {
    return '3–20 characters: letters, numbers, dot, dash or underscore'
  }
}

export function validatePassword(password: string): string | undefined {
  if (password.length < 8) return 'At least 8 characters'
  if (password.length > 128) return 'At most 128 characters'
  if (!/[A-Za-z]/.test(password)) return 'Include at least one letter'
  if (!/\d/.test(password)) return 'Include at least one number'
}
