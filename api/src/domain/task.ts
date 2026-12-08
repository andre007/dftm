import {
  DESCRIPTION_MAX_LENGTH,
  maxLength,
  nfc,
  noControlChars,
  normalizeLineEndings,
  requireVisible,
  TITLE_MAX_LENGTH,
  trim,
  wellFormed,
  type NormalizationRule,
} from '@dftm/shared';

export interface Task {
  id: string;
  title: string;
  description: string;
  createdAt: string;
}

// Limits live in the shared contract so the UI enforces the same numbers.
export { DESCRIPTION_MAX_LENGTH, PAGE_SIZE_MAX, TITLE_MAX_LENGTH } from '@dftm/shared';

// Order matters: wellFormed before nfc/trim (they can't repair it), maxLength after them.
export const TITLE_RULES: readonly NormalizationRule[] = [
  wellFormed(),
  nfc(),
  trim(),
  noControlChars({ problem: 'must be a single line without control characters' }),
  requireVisible(),
  maxLength(TITLE_MAX_LENGTH),
];

export const DESCRIPTION_RULES: readonly NormalizationRule[] = [
  wellFormed(),
  normalizeLineEndings(),
  nfc(),
  trim(),
  noControlChars({
    allow: '\n\t',
    problem: 'must not contain control characters other than newline and tab',
  }),
  requireVisible(),
  maxLength(DESCRIPTION_MAX_LENGTH),
];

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
