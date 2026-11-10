import { lazy, Suspense } from 'react'
import { createBrowserRouter } from 'react-router'
import { AppLayout } from '@/components/layout/AppLayout'
import { PageSpinner } from '@/components/ui/Spinner'
import { GuestOnly, RequireAuth } from '@/features/auth/guards'
import { AccountPage } from '@/pages/AccountPage'
import { NotFoundPage, RouteErrorPage } from '@/pages/ErrorPages'
import { LandingPage } from '@/pages/LandingPage'
import { BudgetsPage } from '@/pages/BudgetsPage'
import { CategoriesPage } from '@/pages/CategoriesPage'
import { TransactionsPage } from '@/pages/TransactionsPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from '@/pages/auth/PasswordPages'
import { SignupPage } from '@/pages/auth/SignupPage'

// The chart library is large and only needed here.
const DashboardPage = lazy(() =>
  import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)

export const routes = [
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <LandingPage /> },
      {
        path: 'login',
        element: (
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        ),
      },
      {
        path: 'signup',
        element: (
          <GuestOnly>
            <SignupPage />
          </GuestOnly>
        ),
      },
      { path: 'forgot-password', element: <ForgotPasswordPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
      {
        path: 'dashboard',
        element: (
          <RequireAuth>
            <Suspense fallback={<PageSpinner />}>
              <DashboardPage />
            </Suspense>
          </RequireAuth>
        ),
      },
      {
        path: 'transactions',
        element: (
          <RequireAuth>
            <TransactionsPage />
          </RequireAuth>
        ),
      },
      {
        path: 'budgets',
        element: (
          <RequireAuth>
            <BudgetsPage />
          </RequireAuth>
        ),
      },
      {
        path: 'categories',
        element: (
          <RequireAuth>
            <CategoriesPage />
          </RequireAuth>
        ),
      },
      {
        path: 'account',
        element: (
          <RequireAuth>
            <AccountPage />
          </RequireAuth>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]

export const createRouter = () => createBrowserRouter(routes)
