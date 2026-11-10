import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useVerifyEmailMutation,
} from '@/api/endpoints'
import { Button } from '@/components/ui/Button'
import { buttonClass } from '@/components/ui/buttonClass'
import { PasswordField, TextField } from '@/components/ui/Field'
import { Alert } from '@/components/ui/Feedback'
import { Spinner } from '@/components/ui/Spinner'
import { AuthCard } from '@/features/auth/AuthCard'
import { validateEmail, validatePassword } from '@/features/auth/validation'
import { errorMessage } from '@/lib/errors'
import { usePageTitle } from '@/lib/usePageTitle'

export function ForgotPasswordPage() {
  usePageTitle('Forgot password')
  const [forgot, { isLoading, isSuccess, error }] = useForgotPasswordMutation()
  const [email, setEmail] = useState('')
  const [touched, setTouched] = useState(false)
  const emailError = touched ? validateEmail(email) : undefined

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (validateEmail(email)) return
    await forgot({ email: email.trim() })
      .unwrap()
      .catch(() => undefined)
  }

  return (
    <AuthCard
      title="Reset your password"
      subtitle="We'll e-mail you a link to choose a new password."
      footer={
        <Link to="/login" className="text-accent hover:underline">
          Back to log in
        </Link>
      }
    >
      {isSuccess ? (
        <Alert tone="success">
          If an account exists for {email.trim()}, a reset link is on its way. The link is valid for
          one hour.
        </Alert>
      ) : (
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
          <Button type="submit" className="w-full" loading={isLoading}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthCard>
  )
}

export function ResetPasswordPage() {
  usePageTitle('Choose a new password')
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [reset, { isLoading, isSuccess, error }] = useResetPasswordMutation()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [touched, setTouched] = useState(false)
  const passwordError = touched ? validatePassword(password) : undefined
  const confirmError = touched && confirm !== password ? 'Passwords do not match' : undefined

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (validatePassword(password) || confirm !== password) return
    await reset({ token, password })
      .unwrap()
      .catch(() => undefined)
  }

  if (!token) {
    return (
      <AuthCard title="Invalid link">
        <Alert tone="error">This reset link is incomplete. Request a new one.</Alert>
        <Link to="/forgot-password" className={buttonClass('primary', 'md', 'w-full')}>
          Request a new link
        </Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Choose a new password">
      {isSuccess ? (
        <div className="space-y-4">
          <Alert tone="success">Password changed. All other sessions were signed out.</Alert>
          <Link to="/login" className={buttonClass('primary', 'md', 'w-full')}>
            Log in
          </Link>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={onSubmit} noValidate>
          {error && <Alert tone="error">{errorMessage(error)}</Alert>}
          <PasswordField
            label="New password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={passwordError}
            hint="At least 8 characters, with a letter and a number"
            required
          />
          <PasswordField
            label="Confirm new password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={confirmError}
            required
          />
          <Button type="submit" className="w-full" loading={isLoading}>
            Change password
          </Button>
        </form>
      )}
    </AuthCard>
  )
}

export function VerifyEmailPage() {
  usePageTitle('Verify e-mail')
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const [verify, { isSuccess, error, isUninitialized }] = useVerifyEmailMutation()
  const sent = useRef(false)

  useEffect(() => {
    // Tokens are single-use: guard against React StrictMode's double effect.
    if (token && !sent.current) {
      sent.current = true
      void verify({ token })
        .unwrap()
        .catch(() => undefined)
    }
  }, [token, verify])

  return (
    <AuthCard title="E-mail verification">
      {!token ? (
        <Alert tone="error">This verification link is incomplete.</Alert>
      ) : isSuccess ? (
        <Alert tone="success">Your e-mail address is verified.</Alert>
      ) : error ? (
        <Alert tone="error">{errorMessage(error, 'This link is invalid or has expired.')}</Alert>
      ) : (
        <div className="flex justify-center py-4 text-muted">
          <Spinner label="Verifying" />
        </div>
      )}
      {!isUninitialized && (
        <Link to="/dashboard" className={buttonClass('primary', 'md', 'w-full')}>
          Go to the dashboard
        </Link>
      )}
    </AuthCard>
  )
}
