import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import type { TaskDto } from '@dftm/shared';
import { createTask, fetchTasksPage, type TasksPage } from '../api/tasks';

export const TASKS_KEY = ['tasks'] as const;

type TasksData = InfiniteData<TasksPage, string | undefined>;

export function useTasks() {
  return useInfiniteQuery({
    queryKey: TASKS_KEY,
    queryFn: ({ pageParam, signal }) => fetchTasksPage(pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextToken,
    // Structural sharing compares arrays index by index. After a prepend every task shifts one
    // index, so it would copy each one into a new (equal) object and re-render every card.
    // prependTask already keeps the old objects, so it isn't needed.
    structuralSharing: false,
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createTask,
    onSuccess: (task) => {
      queryClient.setQueryData<TasksData>(TASKS_KEY, (data) => prependTask(data, task));
    },
  });
}

/**
 * Puts a new task at the top of the first page (the list is newest first). Only the arrays on
 * the path to it are new; every existing task object is kept, so memoized cards don't re-render.
 */
export function prependTask(data: TasksData | undefined, task: TaskDto): TasksData | undefined {
  const [first, ...rest] = data?.pages ?? [];
  if (!data || !first) return data;
  return { ...data, pages: [{ ...first, tasks: [task, ...first.tasks] }, ...rest] };
}
