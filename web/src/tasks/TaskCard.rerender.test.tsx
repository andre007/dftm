import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TaskDto } from '@dftm/shared';
import { mockFetch, response } from '../test/fetch';
import { installIntersectionObserver } from '../test/intersectionObserver';

// TaskCard calls formatDate once per render, and each task here has its own createdAt, so the
// mock counts the renders of each card.
const formatDate = jest.fn((iso: string) => iso);
jest.unstable_mockModule('../ui/formatDate', () => ({
  formatDate,
  formatDateLong: (iso: string) => iso,
}));
const { TasksContainer } = await import('./TasksContainer');

const task = (n: number): TaskDto => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  title: `Task ${n}`,
  description: '',
  createdAt: `2026-12-08T10:00:0${n}.000Z`,
});

const rendersOf = (t: TaskDto) =>
  formatDate.mock.calls.filter(([iso]) => iso === t.createdAt).length;

describe('adding a task', () => {
  beforeEach(() => {
    installIntersectionObserver();
    formatDate.mockClear();
  });

  it('renders only the new card; existing cards are not re-rendered', async () => {
    const fetchMock = mockFetch();
    const created = task(3);
    fetchMock
      .mockResolvedValueOnce(response({ body: [task(2), task(1)] }))
      .mockResolvedValueOnce(response({ status: 201, body: created }));

    render(
      <QueryClientProvider client={new QueryClient()}>
        <TasksContainer />
      </QueryClientProvider>,
    );
    await screen.findByRole('button', { name: /Task 2/ });
    expect(rendersOf(task(1))).toBe(1);
    expect(rendersOf(task(2))).toBe(1);

    await userEvent.click(screen.getByRole('button', { name: 'Add task' }));
    await userEvent.type(screen.getByLabelText('Title'), created.title);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByLabelText('Title')).not.toBeInTheDocument());

    const cards = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(cards[0]).toContain('Task 3');
    expect(rendersOf(created)).toBe(1);
    // The list re-rendered (and the container, for the modal), but these cards did not.
    expect(rendersOf(task(1))).toBe(1);
    expect(rendersOf(task(2))).toBe(1);
  });
});
