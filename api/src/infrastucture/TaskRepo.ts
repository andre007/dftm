import type { Db } from '../db/knex';
import type { CreateTaskDto, GetTasksQuery, Task, TaskRepo, TasksPage } from '../domain/task';
import { COL, decodeCursor, toPage, toTask } from './taskRow';

interface Dependencies {
  db: Db;
}
const TABLE_NAME = 'tasks';

export class KnexTaskRepo implements TaskRepo {
  private readonly db: Db;

  constructor({ db }: Dependencies) {
    this.db = db;
  }

  async getTasks({ limit, nextToken }: GetTasksQuery): Promise<TasksPage> {
    const query = this.db(TABLE_NAME)
      .select('*')
      .orderBy([
        { column: COL.createdAt, order: 'desc' },
        { column: COL.id, order: 'desc' },
      ])
      .limit(limit + 1);

    if (nextToken !== undefined) {
      const { createdAt, id } = decodeCursor(nextToken);

      void query.whereRaw('(??, ??) < (?, ?)', [COL.createdAt, COL.id, createdAt, id]);
    }

    return toPage(await query, limit);
  }

  async createTask(task: CreateTaskDto): Promise<Task> {
    const [row] = await this.db(TABLE_NAME)
      .insert({ [COL.title]: task.title, [COL.description]: task.description ?? null })
      .returning('*');
    if (!row) throw new Error('Insert returned no row');
    return toTask(row);
  }
}
