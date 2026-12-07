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

const rejects = async (input: CreateTaskDto, message: string | RegExp) => {
  await expect(useCase.execute(input)).rejects.toThrow(TaskValidationError);
  await expect(useCase.execute(input)).rejects.toThrow(message);
  expect(createTask).not.toHaveBeenCalled();
};

describe('CreateTask', () => {
  it('stores the task and returns what the repository created', async () => {
    await expect(useCase.execute({ title: 'Write the README' })).resolves.toBe(created);
    expect(stored()).toEqual({ title: 'Write the README' });
  });

  it('logs the created task id, never its content', async () => {
    await useCase.execute({ title: 'Write the README' });

    expect(logger.info).toHaveBeenCalledWith({ 'task.id': created.id }, 'task created');
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain('README');
  });

  it('logs nothing when the task is rejected', async () => {
    await expect(useCase.execute({ title: '' })).rejects.toThrow(TaskValidationError);
    expect(logger.info).not.toHaveBeenCalled();
  });

  describe('input whitelist', () => {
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
  });

  describe('trimming', () => {
    it('trims title and description', async () => {
      await useCase.execute({ title: '  Write the README ', description: '\t soon  \n' });
      expect(stored()).toEqual({ title: 'Write the README', description: 'soon' });
    });

    it('trims Unicode whitespace such as non-breaking spaces', async () => {
      await useCase.execute({ title: ' title　' });
      expect(stored()).toEqual({ title: 'title' });
    });

    it('keeps whitespace inside the text', async () => {
      await useCase.execute({ title: ' a  b ', description: 'line 1\n\tline 2' });
      expect(stored()).toEqual({ title: 'a  b', description: 'line 1\n\tline 2' });
    });
  });

  describe('description presence', () => {
    it.each([
      ['undefined', undefined],
      ['null', null],
    ])('treats %s as absent', async (_label, description) => {
      await useCase.execute({ title: 'a', description });
      expect(stored()).toStrictEqual({ title: 'a' });
    });

    it.each([
      ['empty', ''],
      ['whitespace only', ' \n\t '],
    ])('rejects a description that is %s', async (_label, description) => {
      await rejects({ title: 'a', description }, 'description must contain visible characters');
    });
  });

  describe('visible content', () => {
    it.each([
      ['empty', ''],
      ['spaces', '   '],
      ['a zero-width space', '​'],
      ['zero-width joiners and spaces', ' ‍​ '],
    ])('rejects a title that is %s', async (_label, title) => {
      await rejects({ title }, 'title must contain visible characters');
    });

    it('accepts text that has visible characters around invisible ones', async () => {
      await useCase.execute({ title: 'a​b' });
      expect(stored()).toEqual({ title: 'a​b' });
    });

    it.each([
      ['emoji', '👍'],
      ['punctuation', '?'],
      ['digits', '42'],
      ['Cyrillic', 'Привіт'],
    ])('accepts a title made of %s', async (_label, title) => {
      await useCase.execute({ title });
      expect(stored()).toEqual({ title });
    });
  });

  describe('control characters', () => {
    it.each([
      ['a NUL', 'a\u0000b'],
      ['a newline', 'line 1\nline 2'],
      ['a carriage return', 'a\rb'],
      ['a tab', 'a\tb'],
      ['an escape sequence', 'a\u001b[31mb'],
      ['a C1 control', 'a\u0085b'],
    ])('rejects %s in the title', async (_label, title) => {
      await rejects({ title }, 'title must be a single line without control characters');
    });

    it.each([
      ['a NUL', 'a\u0000b'],
      ['a lone carriage return', 'a\rb'],
      ['an escape sequence', 'a\u001b[31mb'],
    ])('rejects %s in the description', async (_label, description) => {
      await rejects(
        { title: 'a', description },
        'description must not contain control characters other than newline and tab',
      );
    });

    it('converts Windows line endings in the description to \\n', async () => {
      await useCase.execute({ title: 'a', description: 'line 1\r\nline 2' });
      expect(stored()).toEqual({ title: 'a', description: 'line 1\nline 2' });
    });
  });

  describe('Unicode well-formedness', () => {
    it.each([
      ['a lone high surrogate', 'a\ud800b'],
      ['a lone low surrogate', 'a\udc00b'],
    ])('rejects %s in the title', async (_label, title) => {
      await rejects({ title }, 'title contains invalid Unicode');
    });

    it('rejects a lone surrogate in the description', async () => {
      await rejects({ title: 'a', description: '\ud800' }, 'description contains invalid Unicode');
    });

    it('accepts a properly paired surrogate (emoji)', async () => {
      await useCase.execute({ title: '😀' });
      expect(stored()).toEqual({ title: '😀' });
    });
  });

  describe('normalization', () => {
    it('stores text in NFC, so a decomposed "é" becomes one character', async () => {
      await useCase.execute({ title: 'café', description: 'crème' });
      expect(stored()).toEqual({ title: 'café', description: 'crème' });
    });

    it('applies the length limit after normalization', async () => {
      // 200 decomposed "é" = 400 code points as sent, 200 after NFC.
      await useCase.execute({ title: 'é'.repeat(TITLE_MAX_LENGTH) });
      expect(stored()).toEqual({ title: 'é'.repeat(TITLE_MAX_LENGTH) });
    });
  });

  describe('length limits', () => {
    it('measures limits after trimming', async () => {
      await useCase.execute({ title: `  ${'x'.repeat(TITLE_MAX_LENGTH)}  ` });
      expect(stored()).toEqual({ title: 'x'.repeat(TITLE_MAX_LENGTH) });
    });

    it('counts characters, not UTF-16 units, so 200 emoji fit', async () => {
      await expect(useCase.execute({ title: '😀'.repeat(TITLE_MAX_LENGTH) })).resolves.toBe(
        created,
      );
    });

    it('rejects a title over the limit', async () => {
      await rejects(
        { title: 'x'.repeat(TITLE_MAX_LENGTH + 1) },
        `title must be at most ${TITLE_MAX_LENGTH} characters`,
      );
    });

    it('rejects a description over the limit', async () => {
      await rejects(
        { title: 'a', description: 'x'.repeat(DESCRIPTION_MAX_LENGTH + 1) },
        `description must be at most ${DESCRIPTION_MAX_LENGTH} characters`,
      );
    });
  });
});
