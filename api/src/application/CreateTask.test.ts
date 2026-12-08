import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  DESCRIPTION_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  TaskValidationError,
  type CreateTaskDto,
  type Task,
  type TaskRepo,
} from '../domain/task';
import { CreateTask } from './CreateTask';
import type { Logger } from './logger';

const created: Task = {
  id: '00000000-0000-4000-8000-000000000001',
  title: 'Write the README',
  description: '',
  createdAt: '2026-12-07T12:00:00.000Z',
};

let createTask: jest.Mock<TaskRepo['createTask']>;
let logger: { [K in keyof Logger]: jest.Mock<Logger[K]> };
let useCase: CreateTask;

beforeEach(() => {
  createTask = jest.fn<TaskRepo['createTask']>().mockResolvedValue(created);
  logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  useCase = new CreateTask({
    taskRepository: { createTask, getTasks: jest.fn<TaskRepo['getTasks']>() },
    logger,
  });
});

const stored = () => createTask.mock.calls[0]?.[0];

const rejects = async (input: CreateTaskDto, message: string) => {
  const result = useCase.execute(input);
  await expect(result).rejects.toThrow(TaskValidationError);
  await expect(result).rejects.toThrow(message);
  expect(createTask).not.toHaveBeenCalled();
};

describe('CreateTask', () => {
  it('stores the task and returns what the repository created', async () => {
    await expect(useCase.execute({ title: 'Write the README' })).resolves.toBe(created);
    expect(stored()).toEqual({ title: 'Write the README' });
  });

  it('passes only title and description to the repository', async () => {
    const input = {
      title: 'a',
      description: 'b',
      id: 'chosen-by-client',
      createdAt: '1999-01-01T00:00:00.000Z',
    } as CreateTaskDto;

    await useCase.execute(input);

    expect(stored()).toStrictEqual({ title: 'a', description: 'b' });
  });

  it('stores the normalized title and description', async () => {
    await useCase.execute({ title: '  café ', description: ' line 1\r\nline 2 ' });
    expect(stored()).toEqual({ title: 'café', description: 'line 1\nline 2' });
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
  ])('treats a %s description as absent', async (_label, description) => {
    await useCase.execute({ title: 'a', description });
    expect(stored()).toStrictEqual({ title: 'a' });
  });

  describe('rejected input names the field that broke a rule', () => {
    it.each([
      ['no visible characters', '   ', 'title must contain visible characters'],
      ['invalid Unicode', 'a\ud800', 'title contains invalid Unicode'],
      [
        'too long',
        'x'.repeat(TITLE_MAX_LENGTH + 1),
        `title must be at most ${TITLE_MAX_LENGTH} characters`,
      ],
    ])('title: %s', async (_label, title, message) => {
      await rejects({ title }, message);
    });

    it.each([
      ['no visible characters', '', 'description must contain visible characters'],
      [
        'a control character',
        'a\u0000b',
        'description must not contain control characters other than newline and tab',
      ],
      [
        'too long',
        'x'.repeat(DESCRIPTION_MAX_LENGTH + 1),
        `description must be at most ${DESCRIPTION_MAX_LENGTH} characters`,
      ],
    ])('description: %s', async (_label, description, message) => {
      await rejects({ title: 'a', description }, message);
    });

    it('reports the title first when both are invalid', async () => {
      await rejects({ title: '', description: '' }, 'title must contain visible characters');
    });
  });
});
