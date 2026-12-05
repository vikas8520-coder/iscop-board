import { Client, Account, TablesDB, Teams, Storage, Realtime, Channel, Query, ID, Permission, Role } from 'appwrite';

// Appwrite Cloud — ISCOP project. Project ID is public-safe (not a secret).
export const PROJECT_ID = '6b140da70015b346e4cf';
export const ENDPOINT = 'https://cloud.appwrite.io/v1';
export const DATABASE_ID = 'iscop';
export const TASKS_TABLE = 'tasks';
export const ATTACHMENTS_TABLE = 'attachments';
export const BUCKET_ID = 'attachments';
export const TEAM_ID = 'iscop-team';

let client: Client | null = null;
export function getClient(): Client {
  if (!client) {
    client = new Client().setEndpoint(ENDPOINT).setProject(PROJECT_ID);
  }
  return client;
}

// Lazy service factories — only touch window-dependent code in the browser.
export const account = () => new Account(getClient());
export const tablesDB = () => new TablesDB(getClient());
export const teams = () => new Teams(getClient());
export const storage = () => new Storage(getClient());
export const realtime = () => new Realtime(getClient());

export { ID, Query, Permission, Role, Channel };
