import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EnvironmentMatrix } from '../src/features/matrix/EnvironmentMatrix.jsx';
import { FindingDrawer } from '../src/features/matrix/FindingDrawer.jsx';
import { RuleEditorModal } from '../src/features/rules/RuleEditorModal.jsx';

describe('@sealdiff/web Matrix, FindingDrawer, and RuleEditorModal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders PASS, HOLD, No file yet, SealGlyph, and FindingDrawer details', () => {
    const sampleFinding = {
      environmentId: 'env-prod',
      environmentName: 'production',
      variableName: 'API_URL',
      code: 'LOCALHOST',
      severity: 'BLOCK',
      fingerprint: 'LOCALHOST:env-prod:API_URL:seal',
      message: 'API_URL points to a loopback/localhost host in protected environment production.',
      whyItMatters: 'Loopback endpoints fail once deployed.',
      remediation: 'Update API_URL to the deployed hostname.'
    };

    const environments = [
      {
        environmentId: 'env-local',
        name: 'local',
        protected: false,
        hasSnapshot: true,
        verdict: 'PASS',
        statusLabel: 'PASS',
        blockerCount: 0,
        warningCount: 0
      },
      {
        environmentId: 'env-staging',
        name: 'staging',
        protected: false,
        hasSnapshot: false,
        verdict: 'HOLD',
        statusLabel: 'No file yet',
        blockerCount: 0,
        warningCount: 0
      },
      {
        environmentId: 'env-prod',
        name: 'production',
        protected: true,
        hasSnapshot: true,
        verdict: 'HOLD',
        statusLabel: 'HOLD',
        blockerCount: 1,
        warningCount: 0
      }
    ];

    const rows = [
      {
        variableName: 'API_URL',
        rule: { variableName: 'API_URL', requiredIn: ['env-local', 'env-prod'], relation: 'any', isDefault: true },
        cells: {
          'env-local': { hasSnapshot: true, present: true, seal: 'a'.repeat(64), flags: {}, findings: [] },
          'env-staging': { hasSnapshot: false, present: false, seal: null, flags: null, findings: [] },
          'env-prod': {
            hasSnapshot: true,
            present: true,
            seal: 'b'.repeat(64),
            flags: { localhost: true },
            findings: [sampleFinding]
          }
        }
      }
    ];

    const onOpenFinding = vi.fn();
    render(
      <EnvironmentMatrix
        environments={environments}
        rows={rows}
        isUnlocked={true}
        onSelectFile={() => {}}
        onFileError={() => {}}
        onOpenFinding={onOpenFinding}
        onEditRule={() => {}}
      />
    );

    expect(screen.getByText('PASS')).toBeInTheDocument();
    expect(screen.getByText('HOLD')).toBeInTheDocument();
    expect(screen.getAllByText('No file yet').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('AAAA')).toBeInTheDocument();
    expect(screen.getByText('BBBB')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /BLOCK: LOCALHOST/i }));
    expect(onOpenFinding).toHaveBeenCalledWith(sampleFinding);

    render(<FindingDrawer finding={sampleFinding} onClose={() => {}} onEditRule={() => {}} />);
    expect(screen.getByText(/What happened/i)).toBeInTheDocument();
    expect(screen.getByText(/Why it matters/i)).toBeInTheDocument();
    expect(screen.getByText(/How to fix/i)).toBeInTheDocument();
    expect(screen.getByText(sampleFinding.message)).toBeInTheDocument();
  });

  it('submits rule relation and required environments via RuleEditorModal', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ rule: { variableName: 'JWT_SECRET', relation: 'differ' } })
    });
    vi.stubGlobal('fetch', fetchMock);

    const onSaved = vi.fn();
    render(
      <RuleEditorModal
        projectId="proj-1"
        environments={[
          { id: 'env-local', name: 'local', protected: false },
          { id: 'env-prod', name: 'production', protected: true }
        ]}
        initialRule={{
          variableName: 'JWT_SECRET',
          requiredIn: ['env-local', 'env-prod'],
          relation: 'any',
          isDefault: true
        }}
        onClose={() => {}}
        onSaved={onSaved}
      />
    );

    fireEvent.change(screen.getByLabelText(/Cross-environment seal relation/i), {
      target: { value: 'differ' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Save rule/i }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledTimes(1);
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/projects/proj-1/rules/JWT_SECRET',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ requiredIn: ['env-local', 'env-prod'], relation: 'differ' })
      })
    );
  });

  it('dismisses FindingDrawer and RuleEditorModal when clicking the backdrop', () => {
    const onCloseDrawer = vi.fn();
    const { container: drawerContainer } = render(
      <FindingDrawer
        finding={{
          environmentId: 'env-prod',
          environmentName: 'production',
          variableName: 'API_URL',
          code: 'LOCALHOST',
          severity: 'BLOCK',
          fingerprint: 'LOCALHOST:env-prod:API_URL:seal',
          message: 'Blocked.',
          whyItMatters: 'Loopback.',
          remediation: 'Fix URL.'
        }}
        onClose={onCloseDrawer}
        onEditRule={() => {}}
      />
    );
    fireEvent.mouseDown(drawerContainer.querySelector('[role="dialog"]'));
    expect(onCloseDrawer).toHaveBeenCalledTimes(1);

    const onCloseRule = vi.fn();
    const { container: ruleContainer } = render(
      <RuleEditorModal
        projectId="proj-1"
        environments={[{ id: 'env-local', name: 'local', protected: false }]}
        initialRule={null}
        onClose={onCloseRule}
        onSaved={() => {}}
      />
    );
    fireEvent.mouseDown(ruleContainer.querySelector('[role="dialog"]'));
    expect(onCloseRule).toHaveBeenCalledTimes(1);
  });
});
