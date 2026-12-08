import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'sonner';
import { mockFetch, response } from '../test/fetch';
import { TaskModal } from './TaskModal';

const renderCreate = () => {
  const onClose = jest.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TaskModal state={{ mode: 'create' }} onClose={onClose} />
      <Toaster />
    </QueryClientProvider>,
  );
  return { onClose };
};

describe('TaskModal in create mode', () => {
  let fetchMock: ReturnType<typeof mockFetch>;
  beforeEach(() => {
    fetchMock = mockFetch();
  });

  it('highlights an invalid title on Save and sends nothing', async () => {
    renderCreate();
    await userEvent.type(screen.getByLabelText('Title'), '   ');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Title must contain visible characters')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts the trimmed values and closes on success', async () => {
    fetchMock.mockResolvedValueOnce(
      response({
        status: 201,
        body: { id: '1', title: 'Buy milk', description: '', createdAt: '2026-12-08T10:00:00Z' },
      }),
    );
    const { onClose } = renderCreate();
    await userEvent.type(screen.getByLabelText('Title'), '  Buy milk ');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/tasks',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ title: 'Buy milk' }) }),
    );
  });

  it('shows the error and stays open when the POST fails', async () => {
    fetchMock.mockResolvedValueOnce(
      response({ status: 500, body: { message: 'Something went wrong', ref: 'abc' } }),
    );
    const { onClose } = renderCreate();
    await userEvent.type(screen.getByLabelText('Title'), 'Buy milk');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByText('Ref abc')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Title')).toHaveValue('Buy milk');
  });

  it('can always be closed', async () => {
    const { onClose } = renderCreate();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });
});
