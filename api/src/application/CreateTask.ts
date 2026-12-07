import {
  codePointLength,
  DESCRIPTION_MAX_LENGTH,
  descriptionProblem,
  TITLE_MAX_LENGTH,
  titleProblem,
} from '@dftm/shared';
import { TaskValidationError, type CreateTaskDto, type Task, type TaskRepo } from '../domain/task';

interface Dependencies {
  taskRepository: TaskRepo;
}

interface TextRule {
  field: string;
  maxLength: number;
  problem: (text: string) => string | undefined;
}

const TITLE: TextRule = { field: 'title', maxLength: TITLE_MAX_LENGTH, problem: titleProblem };
const DESCRIPTION: TextRule = {
  field: 'description',
  maxLength: DESCRIPTION_MAX_LENGTH,
  problem: descriptionProblem,
};

/**
 * The authoritative check (HTTP schemas are an early guard with the same shared rules).
 * Order matters: well-formedness first (NFC can't fix lone surrogates), then NFC so
 * "é" counts as one character whichever way it was typed, then trim, then the rules.
 */
const normalizeText = (value: string, rule: TextRule): string => {
  if (!value.isWellFormed()) {
    throw new TaskValidationError(`${rule.field} contains invalid Unicode`);
  }
  const text = value.normalize('NFC').trim();
  const problem = rule.problem(text);
  if (problem) {
    throw new TaskValidationError(`${rule.field} ${problem}`);
  }
  if (codePointLength(text) > rule.maxLength) {
    throw new TaskValidationError(`${rule.field} must be at most ${rule.maxLength} characters`);
  }
  return text;
};

export class CreateTask {
  constructor({ taskRepository }: Dependencies) {
    this.taskRepository = taskRepository;
  }

  private readonly taskRepository: TaskRepo;

  async execute(input: CreateTaskDto): Promise<Task> {
    return await this.taskRepository.createTask(this.normalize(input));
  }

  /**
   * Builds the repository input field by field , so callers can't
   * set id, createdAt or anything else.
   */
  private normalize(input: CreateTaskDto): CreateTaskDto {
    const title = normalizeText(input.title, TITLE);
    if (input.description === undefined || input.description === null) {
      return { title };
    }
    // Windows line endings become \n; a lone \r is still rejected as a control character.
    const description = normalizeText(input.description.replace(/\r\n/g, '\n'), DESCRIPTION);
    return { title, description };
  }
}
