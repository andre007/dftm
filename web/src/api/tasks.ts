import { NEXT_TOKEN_HEADER, type CreateTaskBody, type TaskDto } from '@dftm/shared';
import { request } from './http';

export const PAGE_SIZE = 20;

export interface TasksPage {
  tasks: TaskDto[];
  nextToken?: string;
}

export async function fetchTasksPage(
  nextToken: string | undefined,
  signal?: AbortSignal,
): Promise<TasksPage> {
  const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (nextToken) params.set('nextToken', nextToken);
  const res = await request(`/tasks?${params.toString()}`, { signal });
  return {
    tasks: (await res.json()) as TaskDto[],
    nextToken: res.headers.get(NEXT_TOKEN_HEADER) ?? undefined,
  };
}

export async function createTask(body: CreateTaskBody): Promise<TaskDto> {
  const res = await request('/tasks', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return (await res.json()) as TaskDto;
}
