import {
  tablesDB, storage, account, ID, Query, Permission, Role,
  DATABASE_ID, TASKS_TABLE, ATTACHMENTS_TABLE, BUCKET_ID,
} from './appwrite';

export type TaskStatus = 'todo' | 'doing' | 'done';
export const STATUSES: { id: TaskStatus; label: string }[] = [
  { id: 'todo', label: 'To do' },
  { id: 'doing', label: 'Doing' },
  { id: 'done', label: 'Done' },
];

export interface Task {
  $id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  team_id?: string;
  assignee_id?: string;
  assignee_name?: string;
  created_by?: string;
  due_date?: string | null;
  position: number;
  archived: boolean;
  completed_at?: string | null;
  $createdAt: string;
  $updatedAt: string;
}

export interface TaskAttachment {
  $id: string;
  task_id: string;
  file_id: string;
  name: string;
  size?: number;
  mime?: string;
  uploaded_by?: string;
}

export async function listTasks(): Promise<Task[]> {
  const res = await tablesDB().listRows(DATABASE_ID, TASKS_TABLE, [
    Query.equal('archived', false),
    Query.orderAsc('position'),
    Query.limit(500),
  ]);
  return res.rows as unknown as Task[];
}

export async function createTask(input: {
  title: string;
  description?: string;
  status?: TaskStatus;
  assignee_name?: string;
  due_date?: string | null;
}): Promise<Task> {
  const me = await account().get();
  const existing = await listTasks();
  const maxPos = existing.reduce((m, t) => Math.max(m, t.position || 0), 0);
  const row = await tablesDB().createRow(DATABASE_ID, TASKS_TABLE, ID.unique(), {
    title: input.title,
    description: input.description || '',
    status: input.status || 'todo',
    team_id: 'iscop-team',
    assignee_name: input.assignee_name || '',
    due_date: input.due_date || null,
    position: maxPos + 1,
    archived: false,
    created_by: `${me.name} <${me.email}>`,
  });
  return row as unknown as Task;
}

export async function updateTask(id: string, data: Partial<Task>): Promise<Task> {
  const payload: Record<string, unknown> = { ...data };
  if (data.status === 'done' && !data.completed_at) {
    payload.completed_at = new Date().toISOString();
  }
  if (data.status && data.status !== 'done') {
    payload.completed_at = null;
  }
  const row = await tablesDB().updateRow(DATABASE_ID, TASKS_TABLE, id, payload);
  return row as unknown as Task;
}

export async function moveTask(task: Task, status: TaskStatus, before?: Task): Promise<void> {
  const column = (await listTasks())
    .filter((t) => t.status === status && t.$id !== task.$id)
    .sort((a, b) => a.position - b.position);
  let pos: number;
  if (before) {
    pos = before.position - 0.5;
  } else if (column.length) {
    pos = Math.max(...column.map((t) => t.position)) + 1;
  } else {
    pos = 1;
  }
  await updateTask(task.$id, { status, position: pos });
}

export async function deleteTask(id: string): Promise<void> {
  await tablesDB().deleteRow(DATABASE_ID, TASKS_TABLE, id);
}

// ── Attachments ──

export async function listAttachments(taskId: string): Promise<TaskAttachment[]> {
  const res = await tablesDB().listRows(DATABASE_ID, ATTACHMENTS_TABLE, [
    Query.equal('task_id', taskId),
    Query.orderDesc('$createdAt'),
    Query.limit(50),
  ]);
  return res.rows as unknown as TaskAttachment[];
}

export async function uploadAttachment(taskId: string, file: File): Promise<TaskAttachment> {
  const me = await account().get();
  const fileId = ID.unique();
  await storage().createFile(BUCKET_ID, fileId, file, [
    Permission.read(Role.users()),
    Permission.update(Role.users()),
    Permission.delete(Role.users()),
  ]);
  const row = await tablesDB().createRow(DATABASE_ID, ATTACHMENTS_TABLE, ID.unique(), {
    task_id: taskId,
    file_id: fileId,
    name: file.name,
    size: file.size,
    mime: file.type,
    uploaded_by: `${me.name} <${me.email}>`,
  });
  return row as unknown as TaskAttachment;
}

export async function attachmentUrl(fileId: string): Promise<string> {
  return storage().getFileDownload(BUCKET_ID, fileId);
}

export async function deleteAttachment(att: TaskAttachment): Promise<void> {
  await tablesDB().deleteRow(DATABASE_ID, ATTACHMENTS_TABLE, att.$id);
  try { await storage().deleteFile(BUCKET_ID, att.file_id); } catch { /* file may already be gone */ }
}
