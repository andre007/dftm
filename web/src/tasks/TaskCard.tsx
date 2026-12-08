import { memo } from 'react';
import type { TaskDto } from '@dftm/shared';
import { formatDate } from '../ui/formatDate';

interface Props {
  task: TaskDto;
  onOpen: (task: TaskDto) => void;
}

// Memoized: when a task is added, the list re-renders but existing cards keep their props
// (same task object, same onOpen) and are skipped.
export const TaskCard = memo(function TaskCard({ task, onOpen }: Props) {
  return (
    <button
      type="button"
      onClick={() => onOpen(task)}
      className="flex min-h-24 w-full flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
    >
      <span className="line-clamp-3 font-medium break-words">{task.title}</span>
      <time dateTime={task.createdAt} className="mt-auto self-end text-xs text-slate-500">
        {formatDate(task.createdAt)}
      </time>
    </button>
  );
});
