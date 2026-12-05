import { HeadContent, Scripts, createRootRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { account } from '../lib/appwrite'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'ISCOP — Team Tasks' },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <Shell>{children}</Shell>
        <Scripts />
      </body>
    </html>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<{ name: string; email: string } | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    account().get()
      .then((u) => setUser({ name: u.name || u.email, email: u.email }))
      .catch(() => setUser(null))
  }, [])

  // Only show chrome on authed app pages
  const authed = !!user
  return (
    <>
      {authed && (
        <header className="topbar">
          <Link to="/board" className="brand">ISCO<span>P</span></Link>
          <nav className="nav">
            <Link to="/board" activeProps={{ className: 'active' }}>Board</Link>
            <Link to="/team" activeProps={{ className: 'active' }}>Team</Link>
          </nav>
          <div className="spacer" />
          <div className="user-chip">
            <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <span>{user.name}</span>
            <button
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                await account().deleteSession('current').catch(() => {})
                navigate({ to: '/login' })
              }}
            >
              Log out
            </button>
          </div>
        </header>
      )}
      {children}
    </>
  )
}
