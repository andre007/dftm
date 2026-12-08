import type { Knex } from 'knex';

export interface TaskRow {
  id: string;
  title: string;
  description: string | null;
  created_at: Date;
}

export type NewTaskRow = Pick<TaskRow, 'title'> & Partial<Pick<TaskRow, 'description'>>;

declare module 'knex/types/tables' {
  interface Tables {
    tasks: Knex.CompositeTableType<TaskRow, NewTaskRow>;
  }
}
