import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { decodeProjectKey, generateProjectKey } from '@sealdiff/core';
import { GlassEnvelopeModal } from '../src/features/environments/GlassEnvelopeModal.jsx';

describe('@sealdiff/web GlassEnvelopeModal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays local values only on the left and sends exclusively seals and flags on confirm', async () => {
    const rawKey = generateProjectKey();
    const keyBytes = decodeProjectKey(rawKey);
    const projectId = '6760a1b2c3d4e5f60718293a';
    const canarySecret = 'canary-sealdiff-jwt-9f31';

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ snapshot: { id: 'snap-1' } })
    });
    vi.stubGlobal('fetch', fetchMock);

    const onUploaded = vi.fn();
    render(
      <GlassEnvelopeModal
        projectId={projectId}
        environment={{ id: 'env-prod', name: 'production' }}
        keyBytes={keyBytes}
        rawText={`JWT_SECRET=${canarySecret}\nAPI_URL=http://localhost:4000\n`}
        onClose={() => {}}
        onUploaded={onUploaded}
      />
    );

    const jsonPre = await screen.findByTestId('glass-outgoing-json');
    expect(screen.getByText(canarySecret)).toBeInTheDocument();
    expect(jsonPre.textContent).not.toContain(canarySecret);
    expect(jsonPre.textContent).not.toContain(rawKey);
    expect(jsonPre.textContent).not.toContain('localhost:4000');

    const payloadPreview = JSON.parse(jsonPre.textContent);
    expect(payloadPreview.source).toBe('browser');
    expect(payloadPreview.entries).toHaveLength(2);
    expect(payloadPreview.entries[0].seal).toMatch(/^[0-9a-f]{64}$/);
    expect(payloadPreview.entries[1].flags.localhost).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /confirm & seal upload/i }));

    await waitFor(() => {
      expect(onUploaded).toHaveBeenCalledTimes(1);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/v1/projects/${projectId}/environments/env-prod/snapshots`);
    expect(init.body).not.toContain(canarySecret);
    expect(init.body).not.toContain(rawKey);
  });

  it('shows line-number-only parse errors without echoing secret values', async () => {
    const rawKey = generateProjectKey();
    const keyBytes = decodeProjectKey(rawKey);
    const canarySecret = 'canary-unclosed-secret-42';

    render(
      <GlassEnvelopeModal
        projectId="6760a1b2c3d4e5f60718293a"
        environment={{ id: 'env-prod', name: 'production' }}
        keyBytes={keyBytes}
        rawText={`BAD_LINE="${canarySecret}`}
        onClose={() => {}}
        onUploaded={() => {}}
      />
    );

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Line 1');
    expect(alert.textContent).not.toContain(canarySecret);
  });

  it('clears previous prepared payload immediately when rawText changes before new sealing completes', async () => {
    const rawKey = generateProjectKey();
    const keyBytes = decodeProjectKey(rawKey);
    const projectId = '6760a1b2c3d4e5f60718293a';

    const { rerender } = render(
      <GlassEnvelopeModal
        projectId={projectId}
        environment={{ id: 'env-local', name: 'local' }}
        keyBytes={keyBytes}
        rawText="FIRST_KEY=first-secret"
        onClose={() => {}}
        onUploaded={() => {}}
      />
    );

    await screen.findByTestId('glass-outgoing-json');
    expect(screen.getByTestId('glass-outgoing-json').textContent).toContain('FIRST_KEY');

    rerender(
      <GlassEnvelopeModal
        projectId={projectId}
        environment={{ id: 'env-prod', name: 'production' }}
        keyBytes={keyBytes}
        rawText="SECOND_KEY=second-secret"
        onClose={() => {}}
        onUploaded={() => {}}
      />
    );

    // Must not keep FIRST_KEY visible while SECOND_KEY prepares
    expect(screen.queryByTestId('glass-outgoing-json')).not.toBeInTheDocument();
    const nextJson = await screen.findByTestId('glass-outgoing-json');
    expect(nextJson.textContent).toContain('SECOND_KEY');
    expect(nextJson.textContent).not.toContain('FIRST_KEY');
  });
});
