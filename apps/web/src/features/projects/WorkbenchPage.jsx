import { useState, useSyncExternalStore } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  History,
  Play,
  Plus,
  RefreshCw,
  Settings2,
  Shield,
  SlidersHorizontal,
  Trash2
} from 'lucide-react';
import { environmentsApi, projectsApi, rulesApi, snapshotsApi } from '../../lib/apiClient.js';
import {
  getInMemoryProjectKey,
  hasInMemoryProjectKey,
  subscribeKeyStore
} from '../../lib/keyStore.js';
import { StatusStamp } from '../../components/StatusStamp.jsx';
import { KeyGatePanel } from './KeyGatePanel.jsx';
import { EnvironmentMatrix } from '../matrix/EnvironmentMatrix.jsx';
import { GlassEnvelopeModal } from '../environments/GlassEnvelopeModal.jsx';
import { prepareGlassEnvelope } from '../environments/prepareGlassEnvelope.js';
import { DEMO_FIXTURES } from '../environments/demoFixtures.js';
import { SnapshotHistoryModal } from '../environments/SnapshotHistoryModal.jsx';
import { FindingDrawer } from '../matrix/FindingDrawer.jsx';
import { RuleEditorModal } from '../rules/RuleEditorModal.jsx';
import { CiTokensPanel } from '../tokens/CiTokensPanel.jsx';
import styles from './WorkbenchPage.module.css';

export function WorkbenchPage() {
  const { projectId } = useParams();
  const queryClient = useQueryClient();

  const isUnlocked = useSyncExternalStore(
    subscribeKeyStore,
    () => hasInMemoryProjectKey(projectId),
    () => false
  );

  const [showEnvPanel, setShowEnvPanel] = useState(false);
  const [newEnvName, setNewEnvName] = useState('');
  const [newEnvProtected, setNewEnvProtected] = useState(false);
  const [actionError, setActionError] = useState('');

  const [envelopeDraft, setEnvelopeDraft] = useState(null);
  const [activeFinding, setActiveFinding] = useState(null);
  const [editingRule, setEditingRule] = useState(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [runningDemo, setRunningDemo] = useState(false);

  const matrixQuery = useQuery({
    queryKey: ['matrix', projectId],
    queryFn: () => projectsApi.matrix(projectId)
  });

  function refreshMatrix() {
    queryClient.invalidateQueries({ queryKey: ['matrix', projectId] });
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    queryClient.invalidateQueries({ queryKey: ['snapshot-history', projectId] });
  }

  async function handleRunThreeEnvDemo(projectObj, currentKeyBytes) {
    if (!currentKeyBytes || runningDemo) return;
    setActionError('');
    setRunningDemo(true);
    try {
      const localEnv = projectObj.environments.find((e) => e.slug === 'local');
      const stagingEnv = projectObj.environments.find((e) => e.slug === 'staging');
      const prodEnv = projectObj.environments.find((e) => e.slug === 'production');

      const jobs = [
        { env: localEnv, fixture: DEMO_FIXTURES.local },
        { env: stagingEnv, fixture: DEMO_FIXTURES.staging },
        { env: prodEnv, fixture: DEMO_FIXTURES.productionHold }
      ].filter((j) => Boolean(j.env));

      for (const job of jobs) {
        const prepared = await prepareGlassEnvelope({
          projectId: projectObj.id,
          keyBytes: currentKeyBytes,
          text: job.fixture.content
        });
        await snapshotsApi.upload(projectObj.id, job.env.id, prepared.safePayload);
      }

      if (localEnv && stagingEnv && prodEnv) {
        await rulesApi.upsert(projectObj.id, 'JWT_SECRET', {
          requiredIn: [localEnv.id, stagingEnv.id, prodEnv.id],
          relation: 'differ'
        });
      }
      refreshMatrix();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to run sample demo.');
    } finally {
      setRunningDemo(false);
    }
  }

  async function handleAddEnvironment(event) {
    event.preventDefault();
    setActionError('');
    try {
      await environmentsApi.create(projectId, {
        name: newEnvName.trim(),
        protected: newEnvProtected
      });
      setNewEnvName('');
      setNewEnvProtected(false);
      refreshMatrix();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add environment.');
    }
  }

  async function handleToggleProtected(env) {
    setActionError('');
    try {
      await environmentsApi.update(projectId, env.id, { protected: !env.protected });
      refreshMatrix();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update environment.');
    }
  }

  async function handleDeleteEnvironment(envId) {
    setActionError('');
    try {
      await environmentsApi.remove(projectId, envId);
      refreshMatrix();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete environment.');
    }
  }

  if (matrixQuery.isLoading) {
    return (
      <div className={styles.stateBox} role="status">
        Loading project workbench...
      </div>
    );
  }

  if (matrixQuery.isError) {
    return (
      <div className={styles.stateBox} role="alert">
        <p>
          {matrixQuery.error instanceof Error
            ? matrixQuery.error.message
            : 'Unable to load project workbench.'}
        </p>
        <button type="button" className={styles.primaryBtn} onClick={() => matrixQuery.refetch()}>
          <RefreshCw size={16} aria-hidden="true" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  const { project, environments, rows, findings, waivers = [] } = matrixQuery.data;
  const keyBytes = getInMemoryProjectKey(project.id);

  const activeWaiverForFinding = activeFinding
    ? waivers.find(
        (w) =>
          w.environmentId === activeFinding.environmentId &&
          w.variableName === activeFinding.variableName &&
          w.findingCode === activeFinding.code &&
          w.findingFingerprint === activeFinding.fingerprint
      ) || null
    : null;

  function openFixtureInGlassEnvelope(fixture) {
    const targetEnv =
      project.environments.find((e) => e.slug === fixture.envSlug) || project.environments[0];
    if (!targetEnv) return;
    setActionError('');
    setEnvelopeDraft({
      environment: { id: targetEnv.id, name: targetEnv.name },
      rawText: fixture.content
    });
  }

  return (
    <div>
      <Link to="/projects" className={styles.backLink}>
        <ArrowLeft size={16} aria-hidden="true" />
        <span>All projects</span>
      </Link>

      <div className={styles.topHeader}>
        <div>
          <h1 className={styles.title}>{project.name}</h1>
          <div className={styles.slugMeta}>
            <span className="mono">{project.slug}</span> · {project.environments.length} environments
          </div>
        </div>

        <div className={styles.toolbar}>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => setShowHistoryModal(true)}
          >
            <History size={16} aria-hidden="true" />
            <span>Snapshot history</span>
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => setEditingRule({ isNew: true })}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>Add rule</span>
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => setShowEnvPanel((prev) => !prev)}
          >
            <Settings2 size={16} aria-hidden="true" />
            <span>Manage environments</span>
          </button>
        </div>
      </div>

      <KeyGatePanel
        project={project}
        isUnlocked={isUnlocked}
        onProjectUpdated={() => refreshMatrix()}
      />

      {isUnlocked && project.status === 'ready' && keyBytes ? (
        <section className={styles.panelBox} aria-label="Sample fixture onboarding">
          <div className={styles.sampleRow}>
            <div>
              <strong>Synthetic sample fixtures</strong>
              <div className={styles.slugMeta}>
                Runs the same local parse → HMAC seal → Glass Envelope path with fake <code>.example</code> fixtures.
              </div>
            </div>
            <div className={styles.toolbar}>
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={runningDemo}
                onClick={() => handleRunThreeEnvDemo(project, keyBytes)}
              >
                <Play size={14} aria-hidden="true" />
                <span>{runningDemo ? 'Sealing & uploading...' : 'Run 3-env sample demo (HOLD)'}</span>
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => openFixtureInGlassEnvelope(DEMO_FIXTURES.productionHold)}
              >
                Preview production.env.example
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => openFixtureInGlassEnvelope(DEMO_FIXTURES.productionFixed)}
              >
                Preview production-fixed.env.example
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {actionError ? (
        <div className={styles.errorBox} role="alert">
          {actionError}
        </div>
      ) : null}

      {showEnvPanel ? (
        <section className={styles.panelBox} aria-label="Manage project environments">
          <h2 style={{ margin: 0, fontSize: '1rem' }}>Environments (max 6)</h2>
          <div className={styles.envList}>
            {project.environments.map((env) => (
              <div key={env.id} className={styles.envRow}>
                <div>
                  <strong>{env.name}</strong>{' '}
                  <span className="mono" style={{ color: 'var(--ink-secondary)', fontSize: '0.8rem' }}>
                    ({env.slug})
                  </span>{' '}
                  {env.protected ? <StatusStamp status="INFO" text="Protected" /> : null}
                </div>
                <div className={styles.toolbar}>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => handleToggleProtected(env)}
                  >
                    <Shield size={14} aria-hidden="true" />
                    <span>{env.protected ? 'Unprotect' : 'Protect'}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => handleDeleteEnvironment(env.id)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form className={styles.inlineForm} onSubmit={handleAddEnvironment}>
            <label htmlFor="add-env-name" className="srOnly">
              Environment name
            </label>
            <input
              id="add-env-name"
              className={styles.input}
              type="text"
              placeholder="New environment (e.g. qa)"
              required
              maxLength={40}
              value={newEnvName}
              onChange={(e) => setNewEnvName(e.target.value)}
            />
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={newEnvProtected}
                onChange={(e) => setNewEnvProtected(e.target.checked)}
              />
              <span>Protected</span>
            </label>
            <button type="submit" className={styles.primaryBtn}>
              <Plus size={16} aria-hidden="true" />
              <span>Add environment</span>
            </button>
          </form>
        </section>
      ) : null}

      <section className={styles.telemetryRibbon} aria-label="Workspace telemetry">
        <div className={styles.telemetryCard}>
          <span className={styles.telemetryLabel}>Tracked Variables</span>
          <strong className={`${styles.telemetryValue} tabular`}>{rows.length}</strong>
        </div>
        <div className={styles.telemetryCard}>
          <span className={styles.telemetryLabel}>Environments</span>
          <strong className={`${styles.telemetryValue} tabular`}>
            {environments.length} ({environments.filter((e) => e.protected).length} protected)
          </strong>
        </div>
        <div className={styles.telemetryCard}>
          <span className={styles.telemetryLabel}>Active Blockers</span>
          <strong
            className={`${styles.telemetryValue} tabular ${
              findings.some((f) => !f.waived && f.severity === 'BLOCK')
                ? styles.telemetryHold
                : styles.telemetryPass
            }`}
          >
            {findings.filter((f) => !f.waived && f.severity === 'BLOCK').length}
          </strong>
        </div>
        <div className={styles.telemetryCard}>
          <span className={styles.telemetryLabel}>Active Waivers</span>
          <strong className={`${styles.telemetryValue} tabular`}>
            {findings.filter((f) => f.waived).length}
          </strong>
        </div>
      </section>

      <EnvironmentMatrix
        environments={environments}
        rows={rows}
        isUnlocked={isUnlocked && project.status === 'ready'}
        onSelectFile={(env, rawText) => {
          setActionError('');
          setEnvelopeDraft({ environment: env, rawText });
        }}
        onFileError={(msg) => setActionError(msg)}
        onOpenFinding={(finding) => setActiveFinding(finding)}
        onEditRule={(rule) => setEditingRule(rule)}
      />

      <section className={styles.findingsSection} aria-labelledby="findings-summary-heading">
        <h2 id="findings-summary-heading" className={styles.findingsHeading}>
          Findings ({findings.length})
        </h2>
        {findings.length === 0 ? (
          <p className={styles.emptyFindings}>
            No active findings across uploaded environments.
          </p>
        ) : (
          <ul className={styles.findingList}>
            {findings.map((finding) => (
              <li key={`${finding.environmentId}-${finding.variableName}-${finding.code}`}>
                <button
                  type="button"
                  className={styles.findingRowBtn}
                  onClick={() => setActiveFinding(finding)}
                >
                  <span>
                    <strong className="mono">{finding.variableName}</strong> ·{' '}
                    <span>{finding.environmentName}</span> — {finding.message}
                  </span>
                  <StatusStamp
                    status={finding.waived ? 'WAIVED' : finding.severity}
                    text={
                      finding.waived
                        ? `WAIVED · ${finding.code}`
                        : `${finding.severity} · ${finding.code}`
                    }
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CiTokensPanel project={project} />

      {envelopeDraft && keyBytes ? (
        <GlassEnvelopeModal
          projectId={project.id}
          environment={envelopeDraft.environment}
          keyBytes={keyBytes}
          rawText={envelopeDraft.rawText}
          onClose={() => setEnvelopeDraft(null)}
          onUploaded={() => {
            setEnvelopeDraft(null);
            refreshMatrix();
          }}
        />
      ) : null}

      {activeFinding ? (
        <FindingDrawer
          projectId={project.id}
          finding={activeFinding}
          activeWaiver={activeWaiverForFinding}
          onClose={() => setActiveFinding(null)}
          onWaiverChanged={() => {
            setActiveFinding(null);
            refreshMatrix();
          }}
          onEditRule={(variableName) => {
            const existingRow = rows.find((r) => r.variableName === variableName);
            setActiveFinding(null);
            setEditingRule(
              existingRow?.rule || {
                variableName,
                requiredIn: project.environments.map((e) => e.id),
                relation: 'any',
                isDefault: true
              }
            );
          }}
        />
      ) : null}

      {showHistoryModal ? (
        <SnapshotHistoryModal
          projectId={project.id}
          environments={project.environments}
          onClose={() => setShowHistoryModal(false)}
        />
      ) : null}

      {editingRule ? (
        <RuleEditorModal
          projectId={project.id}
          environments={project.environments}
          initialRule={editingRule.isNew ? null : editingRule}
          onClose={() => setEditingRule(null)}
          onSaved={() => {
            setEditingRule(null);
            refreshMatrix();
          }}
        />
      ) : null}
    </div>
  );
}
