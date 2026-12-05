import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { account, realtime, Channel, TEAM_ID } from '../lib/appwrite'
import { track } from '../lib/analytics'
import {
  listTasks, createTask, updateTask, moveTask, deleteTask,
  listAttachments, uploadAttachment, attachmentUrl, deleteAttachment,
  STATUSES, type Task, type TaskStatus, type TaskAttachment,
} from '../lib/tasks'

export const Route = createFileRoute('/board')({ component: Board })

function Board() {
  const navigate = useNavigate()
  const [authed, setAuthed] = useState(false)
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [newOpen, setNewOpen] = useState(false)
  const [detail, setDetail] = useState<Task | null>(null)
  const dragId = useRef<string | null>(null)
  const [dropCol, setDropCol] = useState<TaskStatus | null>(null)

  const refresh = useCallback(async () => {
    try {
      setTasks(await listTasks())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load tasks')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    account().get()
      .then(() => setAuthed(true))
      .catch(() => navigate({ to: '/login' }))
  }, [navigate])

  useEffect(() => {
    if (!authed) return
    refresh()
    // Realtime: any row change in tasks or attachments tables refetches.
    const sub = realtime().subscribe(
      [
        Channel.tablesdb('iscop').table('tasks').row(),
        Channel.tablesdb('iscop').table('attachments').row(),
      ],
      () => refresh(),
    )
    return () => { sub.then((s) => s.close()).catch(() => {}) }
  }, [authed, refresh])

  async function onDrop(status: TaskStatus) {
    setDropCol(null)
    const id = dragId.current
    dragId.current = null
    if (!id) return
    const task = tasks.find((t) => t.$id === id)
    if (!task || task.status === status) return
    // Optimistic
    setTasks((ts) => ts.map((t) => t.$id === id ? { ...t, status } : t))
    try {
      await moveTask(task, status)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Move failed')
      refresh()
    }
  }

  if (!authed) return <div className="loading">Loading…</div>

  const counts = { todo: 0, doing: 0, done: 0 }
  for (const t of tasks) counts[t.status]++

  return (
    <main className="board-wrap">
      <div className="board-head">
        <h1>Task board</h1>
        <span className="counts">{tasks.length} open · {counts.doing} in progress</span>
        <div className="spacer" />
        <button className="btn btn-primary" style={{ width: 'auto' }} onClick={() => setNewOpen(true)}>
          + New task
        </button>
      </div>
      {error && <p className="error-text">{error}</p>}
      {loading ? (
        <div className="loading">Loading tasks…</div>
      ) : (
        <div className="columns">
          {STATUSES.map(({ id, label }) => (
            <section
              key={id}
              className={`column col-${id} ${dropCol === id ? 'drag-over' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDropCol(id) }}
              onDragLeave={() => setDropCol((c) => c === id ? null : c)}
              onDrop={(e) => { e.preventDefault(); onDrop(id) }}
            >
              <header className="column-head">
                <span className="dot" /> {label }
                <span className="n">{counts[id]}</span>
              </header>
              <div className="cards">
                {tasks.filter((t) => t.status === id).map((t) => (
                  <article
                    key={t.$id}
                    className={`card ${dragId.current === t.$id ? 'dragging' : ''}`}
                    draggable
                    onDragStart={() => { dragId.current = t.$id }}
                    onClick={() => setDetail(t)}
                  >
                    <h3>{t.title}</h3>
                    {t.description && <p className="desc">{t.description}</p>}
                    <div className="meta">
                      {t.due_date && (
                        <span className={`due ${new Date(t.due_date) < new Date() && t.status !== 'done' ? 'overdue' : ''}`}>
                          {new Date(t.due_date).toLocaleDateString()}
                        </span>
                      )}
                      {t.assignee_name && <span className="who">{t.assignee_name.slice(0, 1).toUpperCase()}</span>}
                    </div>
                  </article>
                ))}
              </div>
              <button className="new-task-btn" onClick={() => setNewOpen(true)}>+ Add task</button>
            </section>
          ))}
        </div>
      )}

      {newOpen && (
        <NewTaskModal
          onClose={() => setNewOpen(false)}
          onCreate={async (data) => {
            const t = await createTask(data)
            track('task_created', { status: t.status })
            setNewOpen(false)
          }}
        />
      )}

      {detail && (
        <TaskDetail
          task={detail}
          onClose={() => setDetail(null)}
          onChanged={(t) => {
            setDetail(t)
            setTasks((ts) => ts.map((x) => x.$id === t.$id ? t : x))
          }}
          onDeleted={() => {
            setDetail(null)
            setTasks((ts) => ts.filter((x) => x.$id !== detail.$id))
          }}
        />
      )}
    </main>
  )
}

function NewTaskModal({ onClose, onCreate }: {
  onClose: () => void
  onCreate: (d: { title: string; description?: string; assignee_name?: string; due_date?: string | null }) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [assignee, setAssignee] = useState('')
  const [due, setDue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true); setError('')
    try {
      await onCreate({
        title: title.trim(),
        description: desc.trim() || undefined,
        assignee_name: assignee.trim() || undefined,
        due_date: due ? new Date(due).toISOString() : null,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed')
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>New task</h2>
        <form onSubmit={submit}>
          <div className="field">
            <label>Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
          </div>
          <div className="field">
            <label>Description</label>
            <textarea value={desc} onChange={(e) => setDesc(e.target.value)} />
          </div>
          <div className="row2">
            <div className="field">
              <label>Assignee</label>
              <input value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder="Name" />
            </div>
            <div className="field">
              <label>Due date</label>
              <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </div>
          </div>
          {error && <p className="error-text">{error}</p>}
          <div className="actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <div className="spacer" />
            <button className="btn btn-primary" style={{ width: 'auto' }} disabled={busy}>
              {busy ? 'Creating…' : 'Create task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function TaskDetail({ task, onClose, onChanged, onDeleted }: {
  task: Task
  onClose: () => void
  onChanged: (t: Task) => void
  onDeleted: () => void
}) {
  const [t, setT] = useState(task)
  const [atts, setAtts] = useState<TaskAttachment[]>([])
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    listAttachments(t.$id).then(setAtts).catch(() => {})
  }, [t.$id])

  async function save(patch: Partial<Task>) {
    try {
      const updated = await updateTask(t.$id, patch)
      setT(updated); onChanged(updated)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    }
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true); setError('')
    try {
      const att = await uploadAttachment(t.$id, file)
      setAtts((a) => [att, ...a])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function openAttachment(att: TaskAttachment) {
    const url = await attachmentUrl(att.file_id)
    window.open(url, '_blank')
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{t.title}</h2>
        <div className="row2">
          <div className="field">
            <label>Status</label>
            <select value={t.status} onChange={(e) => save({ status: e.target.value as TaskStatus })}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Due date</label>
            <input
              type="date"
              value={t.due_date ? t.due_date.slice(0, 10) : ''}
              onChange={(e) => save({ due_date: e.target.value ? new Date(e.target.value).toISOString() : null })}
            />
          </div>
        </div>
        <div className="field">
          <label>Description</label>
          <textarea
            defaultValue={t.description || ''}
            onBlur={(e) => { if (e.target.value !== (t.description || '')) save({ description: e.target.value }) }}
          />
        </div>
        <div className="field">
          <label>Assignee</label>
          <input
            defaultValue={t.assignee_name || ''}
            onBlur={(e) => { if (e.target.value !== (t.assignee_name || '')) save({ assignee_name: e.target.value }) }}
          />
        </div>

        <div className="attach-list">
          <h4>Attachments</h4>
          {atts.map((a) => (
            <div key={a.$id} className="attach-item">
              <span className="name" onClick={() => openAttachment(a)} style={{ cursor: 'pointer' }}>{a.name}</span>
              {a.size != null && <span className="size">{(a.size / 1024).toFixed(0)} KB</span>}
              <button title="Download" onClick={() => openAttachment(a)}>⬇</button>
              <button title="Delete" onClick={async () => {
                await deleteAttachment(a).catch(() => {})
                setAtts((x) => x.filter((y) => y.$id !== a.$id))
              }}>✕</button>
            </div>
          ))}
          <input ref={fileRef} type="file" hidden onChange={onFile} />
          <button className="btn btn-ghost btn-sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? 'Uploading…' : '+ Attach file'}
          </button>
        </div>

        {error && <p className="error-text">{error}</p>}
        <div className="actions">
          <button className="btn btn-danger btn-sm" onClick={async () => {
            if (!confirm('Delete this task?')) return
            await deleteTask(t.$id).catch((e) => setError(String(e)))
            onDeleted()
          }}>Delete task</button>
          <div className="spacer" />
          <button className="btn btn-ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  )
}
