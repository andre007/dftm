import { useEffect } from 'react';
import { useInView } from 'react-intersection-observer';
import type { TaskDto } from '@dftm/shared';
import { Spinner } from '../ui/Spinner';
import { TaskCard } from './TaskCard';
import { useTasks } from './useTasks';

export function TaskList({ onOpen }: { onOpen: (task: TaskDto) => void }) {
  const {
    data,
    error,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useTasks();
  const { ref, inView } = useInView({ rootMargin: '200px' });

  useEffect(() => {
    if (inView && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) {
      void fetchNextPage();
    }
  }, [inView, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  if (!data) {
    if (!error) return <Spinner label="Loading tasks" />;
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
        <p className="font-medium">Couldn&apos;t load tasks.</p>
        <p className="text-sm">{error.message}</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-3 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const tasks = data.pages.flatMap((page) => page.tasks);
  if (tasks.length === 0) {
    return <p className="py-10 text-center text-slate-500">There are no tasks yet</p>;
  }

  return (
    <>
      <ul className="flex flex-col gap-3">
        {tasks.map((task) => (
          <li key={task.id}>
            <TaskCard task={task} onOpen={onOpen} />
          </li>
        ))}
      </ul>
      {hasNextPage &&
        (isFetchNextPageError ? (
          <p role="alert" className="py-6 text-center text-sm text-red-700">
            Couldn&apos;t load more tasks.{' '}
            <button
              type="button"
              onClick={() => void fetchNextPage()}
              className="font-medium underline"
            >
              Retry
            </button>
          </p>
        ) : (
          <div ref={ref}>
            <Spinner label="Loading more tasks" />
          </div>
        ))}
    </>
  );
}
