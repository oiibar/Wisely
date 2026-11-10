import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'react-toastify'
import { api } from '@/api/baseApi'
import {
  useChangePasswordMutation,
  useDeleteAccountMutation,
  useLogoutAllMutation,
  useMeQuery,
  useResendVerificationMutation,
  useUpdateProfileMutation,
} from '@/api/endpoints'
import { useAppDispatch } from '@/app/store'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { PasswordField, SelectField, TextField } from '@/components/ui/Field'
import { Alert } from '@/components/ui/Feedback'
import { validatePassword, validateUsername } from '@/features/auth/validation'
import { errorMessage } from '@/lib/errors'
import { usePageTitle } from '@/lib/usePageTitle'

/** Same list as the API accepts (server/src/users/dto/update-profile.dto.ts). */
const CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'KZT',
  'RUB',
  'TRY',
  'JPY',
  'CNY',
  'INR',
  'CAD',
  'AUD',
  'CHF',
]

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  const id = title.toLowerCase().replace(/\W+/g, '-')
  return (
    <section aria-labelledby={id} className="card grid gap-4 p-6 md:grid-cols-[14rem_1fr]">
      <div>
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

export function AccountPage() {
  usePageTitle('Account')
  const { data: user } = useMeQuery()
  const dispatch = useAppDispatch()
  const navigate = useNavigate()

  const [username, setUsername] = useState(user?.username ?? '')
  useEffect(() => setUsername(user?.username ?? ''), [user?.username])
  const [currency, setCurrency] = useState(user?.currency ?? 'USD')
  useEffect(() => setCurrency(user?.currency ?? 'USD'), [user?.currency])
  const [updateProfile, profile] = useUpdateProfileMutation()
  const [resend, resendState] = useResendVerificationMutation()

  const [pw, setPw] = useState({ current: '', next: '' })
  const [pwTouched, setPwTouched] = useState(false)
  const [changePassword, pwState] = useChangePasswordMutation()

  const [logoutAll, logoutAllState] = useLogoutAllMutation()
  const [deleteAccount, deleteState] = useDeleteAccountMutation()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')

  if (!user) return null
  const usernameError = validateUsername(username)
  const newPasswordError = pwTouched ? validatePassword(pw.next) : undefined

  const endSession = (message: string) => {
    dispatch(api.util.resetApiState())
    toast.success(message)
    navigate('/', { replace: true })
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <h1 className="text-2xl font-semibold">Account</h1>

      <Section
        title="Profile"
        description="Your username is shown in the header. The currency is used to display amounts; nothing is converted."
      >
        <form
          className="space-y-4"
          noValidate
          onSubmit={async (e: FormEvent) => {
            e.preventDefault()
            if (usernameError) return
            try {
              await updateProfile({ username: username.trim(), currency }).unwrap()
              toast.success('Profile saved')
            } catch (err) {
              toast.error(errorMessage(err))
            }
          }}
        >
          <TextField label="E-mail" value={user.email} readOnly disabled />
          {user.emailVerifiedAt ? (
            <p className="text-xs text-ok">E-mail verified</p>
          ) : (
            <Alert
              tone="warn"
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  loading={resendState.isLoading}
                  disabled={resendState.isSuccess}
                  onClick={async () => {
                    try {
                      await resend().unwrap()
                      toast.success('Verification e-mail sent')
                    } catch (err) {
                      toast.error(errorMessage(err))
                    }
                  }}
                >
                  {resendState.isSuccess ? 'Sent' : 'Resend link'}
                </Button>
              }
            >
              Your e-mail address is not verified yet. Verification is needed to reset a forgotten
              password.
            </Alert>
          )}
          <TextField
            label="Username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={username !== user.username ? usernameError : undefined}
          />
          <SelectField
            label="Display currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            options={CURRENCIES.map((c) => ({ value: c, label: c }))}
          />
          <Button
            type="submit"
            loading={profile.isLoading}
            disabled={
              (username.trim() === user.username && currency === user.currency) ||
              Boolean(usernameError)
            }
          >
            Save profile
          </Button>
        </form>
      </Section>

      <Section title="Password" description="Changing it signs you out on every other device.">
        <form
          className="space-y-4"
          noValidate
          onSubmit={async (e: FormEvent) => {
            e.preventDefault()
            setPwTouched(true)
            if (!pw.current || validatePassword(pw.next)) return
            try {
              await changePassword({ currentPassword: pw.current, newPassword: pw.next }).unwrap()
              toast.success('Password changed')
              setPw({ current: '', next: '' })
              setPwTouched(false)
            } catch (err) {
              toast.error(errorMessage(err))
            }
          }}
        >
          <PasswordField
            label="Current password"
            autoComplete="current-password"
            value={pw.current}
            onChange={(e) => setPw({ ...pw, current: e.target.value })}
            error={pwTouched && !pw.current ? 'Enter your current password' : undefined}
          />
          <PasswordField
            label="New password"
            autoComplete="new-password"
            value={pw.next}
            onChange={(e) => setPw({ ...pw, next: e.target.value })}
            error={newPasswordError}
            hint="At least 8 characters, with a letter and a number"
          />
          <Button type="submit" loading={pwState.isLoading}>
            Change password
          </Button>
        </form>
      </Section>

      <Section
        title="Sessions"
        description="Sign out of Wisely on every browser and device, including this one."
      >
        <div>
          <Button
            variant="secondary"
            loading={logoutAllState.isLoading}
            onClick={async () => {
              try {
                await logoutAll().unwrap()
                endSession('Signed out everywhere')
              } catch (err) {
                toast.error(errorMessage(err))
              }
            }}
          >
            Log out everywhere
          </Button>
        </div>
      </Section>

      <Section
        title="Delete account"
        description="Permanently deletes your account, transactions, categories and budgets. This cannot be undone."
      >
        <div>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            Delete account…
          </Button>
        </div>
      </Section>

      <Dialog
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false)
          setDeletePassword('')
        }}
        title="Delete your account?"
        description="All your transactions, categories and budgets are deleted immediately and cannot be recovered. Export your transactions as CSV first if you want to keep them."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteState.isLoading}
              disabled={!deletePassword}
              onClick={async () => {
                try {
                  await deleteAccount({ password: deletePassword }).unwrap()
                  endSession('Account deleted')
                } catch (err) {
                  toast.error(errorMessage(err))
                }
              }}
            >
              Delete permanently
            </Button>
          </>
        }
      >
        <PasswordField
          label="Confirm with your password"
          autoComplete="current-password"
          value={deletePassword}
          onChange={(e) => setDeletePassword(e.target.value)}
        />
      </Dialog>
    </div>
  )
}
