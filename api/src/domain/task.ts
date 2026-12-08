export interface Task {
  id: string;
  title: string;
  description: string;
  createdAt: string;
}

// Limits and input rules live in the shared contract so the UI enforces the same ones.
export {
  DESCRIPTION_MAX_LENGTH,
  DESCRIPTION_RULES,
  PAGE_SIZE_MAX,
  TITLE_MAX_LENGTH,
  TITLE_RULES,
} from '@dftm/shared';

export interface CreateTaskDto {
  title: string;
  /** Absent (undefined or null), or a non-blank string. */
  description?: string | null;
}

export interface GetTasksQuery {
  limit: number;
  nextToken?: string;
}

export interface TasksPage {
  data: Task[];
  nextToken?: string;
}

export class InvalidCursorError extends Error {
  constructor(message = 'Invalid nextToken') {
    super(message);
    this.name = 'InvalidCursorError';
  }
}

/** Input breaks a task rule (checked after normalization, independent of transport). */
export class TaskValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TaskValidationError';
  }
}

export interface TaskRepo {
  getTasks(query: GetTasksQuery): Promise<TasksPage>;
  createTask(task: CreateTaskDto): Promise<Task>;
}
