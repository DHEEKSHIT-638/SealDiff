import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FindingDrawer } from '../src/features/matrix/FindingDrawer.jsx';
import { SnapshotHistoryModal } from '../src/features/environments/SnapshotHistoryModal.jsx';

describe('@sealdiff/web P1 waivers and snapshot history', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates and revokes a fingerprint-bound waiver in FindingDrawer', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ waiver: { id: 'w-1' } })
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 204
      });
    vi.stubGlobal('fetch', fetchMock);

    const onWaiverChanged = vi.fn();
    const finding = {
      environmentId: 'env-prod',
      environmentName: 'production',
      variableName: 'API_URL',
      code: 'LOCALHOST',
      severity: 'BLOCK',
      fingerprint: 'LOCALHOST:env-prod:API_URL:abc',
      waived: false,
      message: 'API_URL points to localhost.',
      whyItMatters: 'Fails in prod.',
      remediation: 'Use prod URL.'
    };

    const { rerender } = render(
      <FindingDrawer
        projectId="proj-1"
        finding={finding}
        activeWaiver={null}
        onClose={() => {}}
        onEditRule={() => {}}
        onWaiverChanged={onWaiverChanged}
      />
    );

    fireEvent.change(screen.getByLabelText(/Waiver reason/i), {
      target: { value: 'Temporary tunnel during cutover' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Waive exact finding/i }));

    await waitFor(() => expect(onWaiverChanged).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/projects/proj-1/waivers',
      expect.objectContaining({ method: 'POST' })
    );

    rerender(
      <FindingDrawer
        projectId="proj-1"
        finding={{ ...finding, waived: true }}
        activeWaiver={{
          id: 'w-1',
          reason: 'Temporary tunnel during cutover',
          findingFingerprint: finding.fingerprint
        }}
        onClose={() => {}}
        onEditRule={() => {}}
        onWaiverChanged={onWaiverChanged}
      />
    );

    expect(screen.getByText(/Temporary tunnel during cutover/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Revoke waiver/i }));
    await waitFor(() => expect(onWaiverChanged).toHaveBeenCalledTimes(2));
  });

  it('renders SnapshotHistoryModal diff rows between target and baseline snapshots', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        snapshots: [
          {
            id: 's-2',
            environmentId: 'env-prod',
            source: 'browser',
            createdAt: '2026-12-17T13:00:00.000Z',
            entries: [
              { name: 'API_URL', seal: 'b'.repeat(64), flags: {} },
              { name: 'NEW_FLAG', seal: 'c'.repeat(64), flags: {} }
            ]
          },
          {
            id: 's-1',
            environmentId: 'env-prod',
            source: 'browser',
            createdAt: '2026-12-17T12:00:00.000Z',
            entries: [
              { name: 'API_URL', seal: 'a'.repeat(64), flags: {} },
              { name: 'OLD_FLAG', seal: 'd'.repeat(64), flags: {} }
            ]
          }
        ]
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <SnapshotHistoryModal
          projectId="proj-1"
          environments={[{ id: 'env-prod', name: 'production' }]}
          onClose={() => {}}
        />
      </QueryClientProvider>
    );

    await screen.findByText('Seal changed');
    expect(screen.getByText('API_URL')).toBeInTheDocument();
    expect(screen.getByText('Added')).toBeInTheDocument();
    expect(screen.getByText('Removed')).toBeInTheDocument();
  });
});
