import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { api } from '@/api/baseApi'
import { useLoginMutation } from '@/api/endpoints'
import { useAppDispatch } from '@/app/store'
import { Button } from '@/components/ui/Button'
import { PasswordField, TextField } from '@/components/ui/Field'
import { Alert } from '@/components/ui/Feedback'
import { AuthCard } from '@/features/auth/AuthCard'
import { validateEmail } from '@/features/auth/validation'
import { errorMessage } from '@/lib/errors'
import { safeRedirect } from '@/lib/ids'
import { usePageTitle } from '@/lib/usePageTitle'

export function LoginPage() {
  usePageTitle('Log in')
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const [login, { isLoading, error }] = useLoginMutation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [touched, setTouched] = useState(false)

  const emailError = touched ? validateEmail(email) : undefined

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (validateEmail(email) || !password) return
    try {
      await login({ email: email.trim(), password }).unwrap()
      dispatch(api.util.resetApiState()) // drop any anonymous cache, refetch "me"
      navigate(safeRedirect(params.get('redirect')), { replace: true })
    } catch {
      // shown below
    }
  }

  return (
    <AuthCard
      title="Log in to Wisely"
      subtitle="Your budget, on every device."
      footer={
        <>
          New here?{' '}
          <Link to="/signup" className="font-medium text-accent hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        {error && <Alert tone="error">{errorMessage(error)}</Alert>}
        <TextField
          label="E-mail"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={emailError}
          required
        />
        <PasswordField
          label="Password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={touched && !password ? 'Enter your password' : undefined}
          required
        />
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm text-accent hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" className="w-full" loading={isLoading}>
          Log in
        </Button>
      </form>
    </AuthCard>
  )
}
