import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { account, teams, TEAM_ID } from '../lib/appwrite'
import type { Models } from 'appwrite'

export const Route = createFileRoute('/team')({ component: Team })

function Team() {
  const navigate = useNavigate()
  const [authed, setAuthed] = useState(false)
  const [members, setMembers] = useState<Models.Membership[]>([])
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function load() {
    try {
      const res = await teams().listMemberships(TEAM_ID, [])
      setMembers(res.memberships)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load team')
    }
  }

  useEffect(() => {
    account().get()
      .then(() => { setAuthed(true); load() })
      .catch(() => navigate({ to: '/login' }))
  }, [navigate])

  async function invite(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(''); setError('')
    try {
      await teams().createMembership(TEAM_ID, ['member'], inviteEmail, undefined, undefined, undefined, inviteName || undefined)
      setMsg(`Invitation sent to ${inviteEmail}`)
      setInviteEmail(''); setInviteName('')
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite failed')
    } finally {
      setBusy(false)
    }
  }

  if (!authed) return <div className="loading">Loading…</div>

  return (
    <main className="team-wrap">
      <h1>ISCOP Team</h1>
      <p className="muted">Invite teammates — they'll get an email to join the shared board.</p>

      <section className="panel">
        <h3>Invite member</h3>
        <form onSubmit={invite}>
          <div className="row2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="field">
              <label>Email</label>
              <input type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
            </div>
            <div className="field">
              <label>Name (optional)</label>
              <input value={inviteName} onChange={(e) => setInviteName(e.target.value)} />
            </div>
          </div>
          <button className="btn btn-primary" style={{ width: 'auto' }} disabled={busy}>
            {busy ? 'Sending…' : 'Send invite'}
          </button>
          {msg && <p className="muted" style={{ marginTop: '0.6rem' }}>{msg}</p>}
          {error && <p className="error-text">{error}</p>}
        </form>
      </section>

      <section className="panel">
        <h3>Members ({members.length})</h3>
        {members.length === 0 && <p className="muted">No members yet.</p>}
        {members.map((m) => (
          <div key={m.$id} className="member-row">
            <span className="avatar">{(m.userName || m.email || '?').slice(0, 1).toUpperCase()}</span>
            <span>{m.userName || m.email || m.userId}</span>
            <span className="role">{m.roles.join(', ') || 'member'}{m.confirm ? '' : ' · invited'}</span>
          </div>
        ))}
      </section>
    </main>
  )
}
