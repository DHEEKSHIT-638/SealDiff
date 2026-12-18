import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppRoutes } from '../src/app/App.jsx';

describe('@sealdiff/web App routing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows Sign in / Register when unauthenticated', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ error: { code: 'UNAUTHENTICATED', message: 'Auth required' } })
      })
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/projects']}>
          <AppRoutes />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Sign in/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('tab', { name: /Register/i })).toBeInTheDocument();
  });

  it('renders owned projects list when authenticated', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          projects: [
            {
              id: 'proj-1',
              name: 'Demo Service',
              slug: 'demo-service',
              status: 'ready',
              environments: [{ id: '1' }, { id: '2' }, { id: '3' }]
            }
          ]
        })
      })
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/projects']}>
          <AppRoutes initialUser={{ id: 'u1', name: 'Alice', email: 'alice@sealdiff.example' }} />
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Demo Service')).toBeInTheDocument();
    });
    expect(screen.getByText('Key initialized')).toBeInTheDocument();

    // Signing out must clear cached queries to prevent cross-account stale reads
    expect(qc.getQueryCache().getAll().length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Sign out/i }));
    await waitFor(() => {
      expect(qc.getQueryCache().getAll()).toHaveLength(0);
    });
  });
});
