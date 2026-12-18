import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CiTokensPanel } from '../src/features/tokens/CiTokensPanel.jsx';

describe('@sealdiff/web CiTokensPanel', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a CI token, displays plaintext once, and supports revocation', async () => {
    const tokens = [];
    const fetchMock = vi.fn(async (url, init = {}) => {
      if (url === '/api/v1/projects/proj-1/tokens' && (!init.method || init.method === 'GET')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ tokens: [...tokens] })
        };
      }
      if (url === '/api/v1/projects/proj-1/tokens' && init.method === 'POST') {
        const created = {
          id: 'tok-1',
          projectId: 'proj-1',
          name: 'github-prod',
          scopes: ['gate:check'],
          allowedEnvironmentIds: ['env-prod'],
          lastUsedAt: null,
          revokedAt: null,
          createdAt: '2026-12-17T12:00:00.000Z'
        };
        tokens.push(created);
        return {
          ok: true,
          status: 201,
          json: async () => ({ tokenId: 'tok-1', token: 'sdl_tok_synthetic_one_time_token' })
        };
      }
      if (url === '/api/v1/projects/proj-1/tokens/tok-1' && init.method === 'DELETE') {
        tokens[0] = { ...tokens[0], revokedAt: '2026-12-17T12:05:00.000Z' };
        return { ok: true, status: 204 };
      }
      throw new Error(`Unexpected fetch ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <CiTokensPanel
          project={{
            id: 'proj-1',
            status: 'ready',
            environments: [
              { id: 'env-local', name: 'local', protected: false },
              { id: 'env-prod', name: 'production', protected: true }
            ]
          }}
        />
      </QueryClientProvider>
    );

    await screen.findByText(/No CI tokens created yet/i);
    fireEvent.change(screen.getByLabelText(/Token label/i), { target: { value: 'github-prod' } });
    fireEvent.click(screen.getByRole('button', { name: /Create CI token/i }));

    const revealed = await screen.findByTestId('revealed-ci-token');
    expect(revealed).toHaveTextContent('sdl_tok_synthetic_one_time_token');
    await screen.findByText('github-prod');

    fireEvent.click(screen.getByRole('button', { name: /Revoke/i }));
    await waitFor(() => {
      expect(screen.getByText('Revoked')).toBeInTheDocument();
    });
  });
});
