import { describe, expect, it, jest } from '@jest/globals';
import { PAGE_SIZE_MAX, type TaskRepo, type TasksPage } from '../domain/task';
import { GetTasks } from './GetTasks';
import type { Logger } from './logger';

const setup = () => {
  const page: TasksPage = { data: [], nextToken: 'next' };
  const getTasks = jest.fn<TaskRepo['getTasks']>().mockResolvedValue(page);
  const taskRepository: TaskRepo = { getTasks, createTask: jest.fn<TaskRepo['createTask']>() };
  const logger: { [K in keyof Logger]: jest.Mock<Logger[K]> } = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
  return { useCase: new GetTasks({ taskRepository, logger }), getTasks, page };
};

describe('GetTasks', () => {
  it('defaults the page size to the ceiling', async () => {
    const { useCase, getTasks } = setup();
    await useCase.execute();
    expect(getTasks).toHaveBeenCalledWith({ limit: PAGE_SIZE_MAX, nextToken: undefined });
  });

  it('keeps a limit below the ceiling', async () => {
    const { useCase, getTasks } = setup();
    await useCase.execute(3);
    expect(getTasks).toHaveBeenCalledWith({ limit: 3, nextToken: undefined });
  });

  it('clamps a limit above the ceiling', async () => {
    const { useCase, getTasks } = setup();
    await useCase.execute(500);
    expect(getTasks).toHaveBeenCalledWith({ limit: PAGE_SIZE_MAX, nextToken: undefined });
  });

  it('passes the token through untouched and returns the repository page', async () => {
    const { useCase, getTasks, page } = setup();
    await expect(useCase.execute(5, 'opaque')).resolves.toBe(page);
    expect(getTasks).toHaveBeenCalledWith({ limit: 5, nextToken: 'opaque' });
  });
});
