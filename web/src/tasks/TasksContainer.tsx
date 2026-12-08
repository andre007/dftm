import { useCallback, useState } from 'react';
import type { TaskDto } from '@dftm/shared';
import { TaskList } from './TaskList';
import { TaskModal, type ModalState } from './TaskModal';

export function TasksContainer() {
  const [modal, setModal] = useState<ModalState>({ mode: 'closed' });
  // Stable, so memoized cards don't re-render when the container does.
  const openTask = useCallback((task: TaskDto) => setModal({ mode: 'view', task }), []);
  const close = useCallback(() => setModal({ mode: 'closed' }), []);

  return (
    <section className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Tasks</h1>
        <button
          type="button"
          onClick={() => setModal({ mode: 'create' })}
          aria-label="Add task"
          className="flex size-10 items-center justify-center rounded-full bg-indigo-600 text-2xl leading-none text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
        >
          +
        </button>
      </div>
      <TaskList onOpen={openTask} />
      <TaskModal state={modal} onClose={close} />
    </section>
  );
}
