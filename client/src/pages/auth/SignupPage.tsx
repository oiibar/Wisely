import { type FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'react-toastify'
import { api } from '@/api/baseApi'
import { useSignupMutation } from '@/api/endpoints'
import { useAppDispatch } from '@/app/store'
import { Button } from '@/components/ui/Button'
import { PasswordField, TextField } from '@/components/ui/Field'
import { Alert } from '@/components/ui/Feedback'
import { AuthCard } from '@/features/auth/AuthCard'
import { validateEmail, validatePassword, validateUsername } from '@/features/auth/validation'
import { errorMessage } from '@/lib/errors'
import { usePageTitle } from '@/lib/usePageTitle'

export function SignupPage() {
  usePageTitle('Sign up')
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const [signup, { isLoading, error }] = useSignupMutation()
  const [form, setForm] = useState({ email: '', username: '', password: '', confirm: '' })
  const [touched, setTouched] = useState(false)

  const errors = {
    email: validateEmail(form.email),
    username: validateUsername(form.username),
    password: validatePassword(form.password),
    confirm: form.confirm !== form.password ? 'Passwords do not match' : undefined,
  }
  const show = (k: keyof typeof errors) => (touched ? errors[k] : undefined)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.value })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (Object.values(errors).some(Boolean)) return
    try {
      await signup({
        email: form.email.trim(),
        username: form.username.trim(),
        password: form.password,
      }).unwrap()
      dispatch(api.util.resetApiState())
      toast.success('Welcome! Check your inbox to verify your e-mail.')
      navigate('/dashboard', { replace: true })
    } catch {
      // shown below
    }
  }

  return (
    <AuthCard
      title="Create your account"
      subtitle="Free. Track income, spending and monthly budgets in one place."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Log in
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
          value={form.email}
          onChange={set('email')}
          error={show('email')}
          required
        />
        <TextField
          label="Username"
          autoComplete="username"
          value={form.username}
          onChange={set('username')}
          error={show('username')}
          hint="3–20 characters: letters, numbers, dot, dash or underscore"
          required
        />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          value={form.password}
          onChange={set('password')}
          error={show('password')}
          hint="At least 8 characters, with a letter and a number"
          required
        />
        <PasswordField
          label="Confirm password"
          autoComplete="new-password"
          value={form.confirm}
          onChange={set('confirm')}
          error={show('confirm')}
          required
        />
        <Button type="submit" className="w-full" loading={isLoading}>
          Create account
        </Button>
      </form>
    </AuthCard>
  )
}
