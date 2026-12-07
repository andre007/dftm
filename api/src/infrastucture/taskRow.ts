import type { TaskRow } from '../db/tables';
import { InvalidCursorError, type Task, type TasksPage } from '../domain/task';

export const COL = {
  id: 'id',
  title: 'title',
  description: 'description',
  createdAt: 'created_at',
} as const satisfies Record<keyof Task, keyof TaskRow>;

export interface Cursor {
  createdAt: string;
  id: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const toTask = (row: TaskRow): Task => ({
  id: row[COL.id],
  title: row[COL.title],
  description: row[COL.description] ?? '',
  createdAt: row[COL.createdAt].toISOString(),
});

export const encodeCursor = (cursor: Cursor): string =>
  Buffer.from(JSON.stringify(cursor)).toString('base64url');

export const decodeCursor = (token: string): Cursor => {
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
  } catch {
    throw new InvalidCursorError();
  }
  const cursor = value as Partial<Cursor> | null;
  if (
    typeof cursor?.createdAt !== 'string' ||
    typeof cursor.id !== 'string' ||
    !UUID.test(cursor.id)
  ) {
    throw new InvalidCursorError();
  }
  const createdAt = new Date(cursor.createdAt);
  if (Number.isNaN(createdAt.getTime())) throw new InvalidCursorError();
  // Normalized to ISO so Postgres never sees a date format it can't parse.
  return { createdAt: createdAt.toISOString(), id: cursor.id };
};

/** `rows` was fetched with `limit + 1`; the extra row only signals that another page exists. */
export const toPage = (rows: TaskRow[], limit: number): TasksPage => {
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const last = pageRows.at(-1);

  const page: TasksPage = { data: pageRows.map(toTask) };
  if (hasMore && last) {
    const { createdAt, id } = toTask(last);
    page.nextToken = encodeCursor({ createdAt, id });
  }
  return page;
};
