import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router'
import { toast } from 'react-toastify'
import { api } from '@/api/baseApi'
import { useLogoutMutation, useMeQuery } from '@/api/endpoints'
import { useAppDispatch } from '@/app/store'
import { Button } from '@/components/ui/Button'
import { buttonClass } from '@/components/ui/buttonClass'
import { Logo } from './Logo'

const NAV = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/transactions', label: 'Transactions' },
  { to: '/budgets', label: 'Budgets' },
  { to: '/categories', label: 'Categories' },
]

const navClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-raised text-fg' : 'text-muted hover:text-fg'
  }`

export function AppLayout() {
  const { data: user } = useMeQuery()
  const [logout, { isLoading }] = useLogoutMutation()
  const [menuOpen, setMenuOpen] = useState(false)
  const dispatch = useAppDispatch()
  const navigate = useNavigate()

  async function onLogout() {
    try {
      await logout().unwrap()
    } catch {
      // The session is gone either way; the cookies are cleared by the server when reachable.
    }
    dispatch(api.util.resetApiState())
    toast.success('Logged out')
    navigate('/')
  }

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-fg"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-border bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <Link to={user ? '/dashboard' : '/'} className="flex items-center gap-2 font-semibold">
            <Logo />
            <span>Wisely</span>
          </Link>

          {user && (
            <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} className={navClass}>
                  {n.label}
                </NavLink>
              ))}
            </nav>
          )}

          <div className="ml-auto flex items-center gap-2">
            {user ? (
              <>
                <NavLink
                  to="/account"
                  className={({ isActive }) => `hidden md:inline-flex ${navClass({ isActive })}`}
                >
                  <span className="max-w-[10rem] truncate">{user.username}</span>
                </NavLink>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onLogout}
                  loading={isLoading}
                  className="hidden md:inline-flex"
                >
                  Log out
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="md:hidden"
                  aria-expanded={menuOpen}
                  aria-controls="mobile-nav"
                  onClick={() => setMenuOpen((o) => !o)}
                >
                  Menu
                </Button>
              </>
            ) : (
              <>
                <Link to="/login" className={buttonClass('ghost', 'sm')}>
                  Log in
                </Link>
                <Link to="/signup" className={buttonClass('primary', 'sm')}>
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>

        {user && menuOpen && (
          <nav
            id="mobile-nav"
            aria-label="Main"
            className="border-t border-border px-4 py-2 md:hidden"
          >
            <ul className="flex flex-col gap-1">
              {[...NAV, { to: '/account', label: 'Account' }].map((n) => (
                <li key={n.to}>
                  <NavLink to={n.to} className={navClass} onClick={() => setMenuOpen(false)}>
                    {n.label}
                  </NavLink>
                </li>
              ))}
              <li>
                <button type="button" className={navClass({ isActive: false })} onClick={onLogout}>
                  Log out
                </button>
              </li>
            </ul>
          </nav>
        )}
      </header>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border py-6 text-center text-xs text-muted">
        Wisely · personal budget manager ·{' '}
        <a className="underline hover:text-fg" href="https://github.com/oiibar/Wisely">
          Source on GitHub
        </a>
      </footer>
    </div>
  )
}
