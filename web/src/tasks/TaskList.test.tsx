import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TaskDto } from '@dftm/shared';
import { mockFetch, response } from '../test/fetch';
import { installIntersectionObserver, setIntersecting } from '../test/intersectionObserver';
import { TaskList } from './TaskList';

const task = (n: number): TaskDto => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  title: `Task ${n}`,
  description: '',
  createdAt: '2026-12-08T10:00:00.000Z',
});

const renderList = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onOpen = jest.fn();
  render(
    <QueryClientProvider client={client}>
      <TaskList onOpen={onOpen} />
    </QueryClientProvider>,
  );
  return { onOpen };
};

describe('TaskList', () => {
  let fetchMock: ReturnType<typeof mockFetch>;
  beforeEach(() => {
    installIntersectionObserver();
    fetchMock = mockFetch();
  });

  it('shows a spinner, then the empty message', async () => {
    fetchMock.mockResolvedValueOnce(response({ body: [] }));
    renderList();
    expect(screen.getByRole('status')).toHaveTextContent('Loading tasks');
    expect(await screen.findByText('There are no tasks yet')).toBeInTheDocument();
  });

  it('shows the tasks and opens one on click', async () => {
    fetchMock.mockResolvedValueOnce(response({ body: [task(1), task(2)] }));
    const { onOpen } = renderList();
    const card = await screen.findByRole('button', { name: /Task 1/ });
    expect(screen.getByRole('button', { name: /Task 2/ })).toBeInTheDocument();
    await userEvent.click(card);
    expect(onOpen).toHaveBeenCalledWith(task(1));
  });

  it('shows an error with Retry when the first load fails, and recovers', async () => {
    fetchMock
      .mockResolvedValueOnce(response({ status: 500, body: { message: 'Internal error' } }))
      .mockResolvedValueOnce(response({ body: [task(1)] }));
    renderList();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Couldn't load tasks.");
    expect(alert).toHaveTextContent('Internal error');

    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: /Task 1/ })).toBeInTheDocument();
  });

  it('says so when the server is unreachable', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderList();
    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the server");
  });

  it('loads the next page when the bottom comes into view', async () => {
    fetchMock
      .mockResolvedValueOnce(response({ body: [task(1)], headers: { 'x-next-token': 'p2' } }))
      .mockResolvedValueOnce(response({ body: [task(2)] }));
    renderList();
    await screen.findByRole('button', { name: /Task 1/ });
    expect(screen.getByRole('status')).toHaveTextContent('Loading more tasks');

    act(() => setIntersecting(true));
    expect(await screen.findByRole('button', { name: /Task 2/ })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/tasks?limit=20&nextToken=p2',
      expect.anything(),
    );
    // Last page: no more spinner.
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('offers a retry when a next page fails, keeping the loaded tasks', async () => {
    fetchMock
      .mockResolvedValueOnce(response({ body: [task(1)], headers: { 'x-next-token': 'p2' } }))
      .mockResolvedValueOnce(response({ status: 503, body: { message: 'Down' } }))
      .mockResolvedValueOnce(response({ body: [task(2)] }));
    renderList();
    await screen.findByRole('button', { name: /Task 1/ });

    act(() => setIntersecting(true));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Couldn't load more tasks.");
    expect(screen.getByRole('button', { name: /Task 1/ })).toBeInTheDocument();

    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: /Task 2/ })).toBeInTheDocument();
  });
});
