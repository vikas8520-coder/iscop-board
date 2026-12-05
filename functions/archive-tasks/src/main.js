import { Client, TablesDB, Query } from 'node-appwrite';

/**
 * Nightly archive job: marks tasks `done` more than 7 days ago as archived.
 * Runs on Appwrite Functions schedule (interval: 1440 min ≈ daily).
 * Appwrite injects APPWRITE_FUNCTION_API_ENDPOINT / _PROJECT_ID / _API_KEY.
 */
export default async ({ req, res, log, error }) => {
  const client = new Client()
    .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT)
    .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
    .setKey(process.env.APPWRITE_FUNCTION_API_KEY);

  const tables = new TablesDB(client);
  const DATABASE_ID = process.env.APPWRITE_FUNCTION_DATABASE_ID || 'iscop';
  const TABLE_ID = 'tasks';

  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  let archived = 0;
  let cursor;
  do {
    const queries = [
      Query.equal('status', 'done'),
      Query.equal('archived', false),
      Query.lessThan('completed_at', cutoff),
      Query.limit(100),
      ...(cursor ? [Query.cursorAfter(cursor)] : []),
    ];
    const { rows, total } = await tables.listRows(DATABASE_ID, TABLE_ID, queries);

    for (const row of rows) {
      await tables.updateRow(DATABASE_ID, TABLE_ID, row.$id, { archived: true });
      archived++;
    }
    cursor = rows.length === 100 ? rows[rows.length - 1].$id : undefined;
    if (!rows.length) break;
    if (archived >= total) break;
  } while (cursor);

  log(`Archived ${archived} tasks completed before ${cutoff}`);
  return res.json({ ok: true, archived, cutoff });
};
