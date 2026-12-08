import { applyNormalizationRules, InvalidTextError, type NormalizationRule } from '@dftm/shared';
import {
  DESCRIPTION_RULES,
  TITLE_RULES,
  TaskValidationError,
  type CreateTaskDto,
  type Task,
  type TaskRepo,
} from '../domain/task';
import type { Logger } from './logger';

interface Dependencies {
  taskRepository: TaskRepo;
  logger: Logger;
}

const normalizeField = (
  field: keyof CreateTaskDto,
  value: string,
  rules: readonly NormalizationRule[],
): string => {
  try {
    return applyNormalizationRules(value, rules);
  } catch (err) {
    if (err instanceof InvalidTextError) throw new TaskValidationError(`${field} ${err.problem}`);
    throw err;
  }
};

export class CreateTask {
  constructor({ taskRepository, logger }: Dependencies) {
    this.taskRepository = taskRepository;
    this.logger = logger;
  }

  private readonly taskRepository: TaskRepo;
  private readonly logger: Logger;

  async execute(input: CreateTaskDto): Promise<Task> {
    const task = await this.taskRepository.createTask(this.normalize(input));
    this.logger.info({ 'task.id': task.id }, 'task created');
    return task;
  }

  // Builds a new object from known fields only, so a client can't set id or createdAt.
  private normalize(input: CreateTaskDto): CreateTaskDto {
    const title = normalizeField('title', input.title, TITLE_RULES);
    if (input.description === undefined || input.description === null) {
      return { title };
    }
    return {
      title,
      description: normalizeField('description', input.description, DESCRIPTION_RULES),
    };
  }
}
