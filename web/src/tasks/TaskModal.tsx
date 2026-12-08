import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { TaskDto } from '@dftm/shared';
import { ApiError } from '../api/http';
import { formatDateLong } from '../ui/formatDate';
import { useCreateTask } from './useTasks';
import { validateTaskForm, type TaskFormErrors, type TaskFormValues } from './validateTask';

export type ModalState = { mode: 'closed' } | { mode: 'view'; task: TaskDto } | { mode: 'create' };

export function TaskModal({ state, onClose }: { state: ModalState; onClose: () => void }) {
  return (
    <Dialog open={state.mode !== 'closed'} onClose={onClose} className="relative z-50">
      <DialogBackdrop className="fixed inset-0 bg-slate-900/40" />
      <div className="fixed inset-0 flex items-end justify-center p-0 sm:items-center sm:p-4">
        <DialogPanel className="max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:max-w-lg sm:rounded-2xl">
          {state.mode === 'view' && <TaskDetails task={state.task} onClose={onClose} />}
          {state.mode === 'create' && <CreateTaskForm onClose={onClose} />}
        </DialogPanel>
      </div>
    </Dialog>
  );
}

function ModalHeader({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <DialogTitle className="text-lg font-semibold break-words">{children}</DialogTitle>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="-m-1 rounded-lg p-1 text-2xl leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-800"
      >
        ×
      </button>
    </div>
  );
}

function TaskDetails({ task, onClose }: { task: TaskDto; onClose: () => void }) {
  return (
    <>
      <ModalHeader onClose={onClose}>{task.title}</ModalHeader>
      <dl className="space-y-4 text-sm">
        <div>
          <dt className="font-medium text-slate-500">Description</dt>
          <dd className="mt-1 whitespace-pre-wrap break-words">
            {task.description || <span className="text-slate-400">No description</span>}
          </dd>
        </div>
        <div>
          <dt className="font-medium text-slate-500">Created</dt>
          <dd className="mt-1">
            <time dateTime={task.createdAt}>{formatDateLong(task.createdAt)}</time>
          </dd>
        </div>
      </dl>
    </>
  );
}

const fieldClass = (invalid: boolean) =>
  `mt-1 w-full rounded-lg border px-3 py-2 shadow-sm outline-none focus:ring-2 ${
    invalid
      ? 'border-red-500 focus:ring-red-200'
      : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
  }`;

function CreateTaskForm({ onClose }: { onClose: () => void }) {
  const [values, setValues] = useState<TaskFormValues>({ title: '', description: '' });
  const [errors, setErrors] = useState<TaskFormErrors>({});
  const createTask = useCreateTask();

  const change = (field: keyof TaskFormValues) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = validateTaskForm(values);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    createTask.mutate(result.body, {
      onSuccess: onClose,
      onError: (err) =>
        toast.error(err.message, {
          description: err instanceof ApiError && err.ref ? `Ref ${err.ref}` : undefined,
        }),
    });
  };

  return (
    <form onSubmit={submit} noValidate>
      <ModalHeader onClose={onClose}>New task</ModalHeader>
      <div className="space-y-4">
        <label className="block text-sm font-medium">
          Title
          <input
            value={values.title}
            onChange={(e) => change('title')(e.target.value)}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? 'title-error' : undefined}
            className={fieldClass(Boolean(errors.title))}
            autoFocus
          />
        </label>
        {errors.title && (
          <p id="title-error" className="-mt-3 text-sm text-red-600">
            {errors.title}
          </p>
        )}
        <label className="block text-sm font-medium">
          Description <span className="font-normal text-slate-400">(optional)</span>
          <textarea
            value={values.description}
            onChange={(e) => change('description')(e.target.value)}
            rows={4}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? 'description-error' : undefined}
            className={fieldClass(Boolean(errors.description))}
          />
        </label>
        {errors.description && (
          <p id="description-error" className="-mt-3 text-sm text-red-600">
            {errors.description}
          </p>
        )}
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={createTask.isPending}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {createTask.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}
