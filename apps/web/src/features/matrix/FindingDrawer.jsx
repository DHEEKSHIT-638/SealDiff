import { useEffect, useState } from 'react';
import { ShieldOff, SlidersHorizontal, X } from 'lucide-react';
import { waiversApi } from '../../lib/apiClient.js';
import { StatusStamp } from '../../components/StatusStamp.jsx';
import styles from './FindingDrawer.module.css';

export function FindingDrawer({
  projectId,
  finding,
  activeWaiver,
  onClose,
  onEditRule,
  onWaiverChanged
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!finding) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [finding, onClose]);

  if (!finding) return null;

  const isHeuristic = finding.code === 'HASH_CUT' || finding.code === 'WHITESPACE';

  async function handleCreateWaiver(event) {
    event.preventDefault();
    if (!projectId) return;
    setError('');
    setBusy(true);
    try {
      await waiversApi.create(projectId, {
        environmentId: finding.environmentId,
        variableName: finding.variableName,
        findingCode: finding.code,
        findingFingerprint: finding.fingerprint,
        reason: reason.trim()
      });
      setReason('');
      if (onWaiverChanged) onWaiverChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create waiver.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeWaiver() {
    if (!projectId || !activeWaiver) return;
    setError('');
    setBusy(true);
    try {
      await waiversApi.remove(projectId, activeWaiver.id);
      if (onWaiverChanged) onWaiverChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke waiver.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="finding-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className={styles.drawer}>
        <header className={styles.header}>
          <div>
            <StatusStamp
              status={finding.waived ? 'WAIVED' : finding.severity}
              text={
                finding.waived
                  ? `WAIVED · ${finding.code}`
                  : `${finding.severity} · ${finding.code}`
              }
            />
            <h2 id="finding-title" className={styles.title}>
              <span className="mono">{finding.variableName}</span> in {finding.environmentName}
            </h2>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose}>
            <X size={16} aria-hidden="true" />
            <span>Close</span>
          </button>
        </header>

        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>What happened</h3>
          <p className={styles.sectionBody}>{finding.message}</p>
        </div>

        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Why it matters</h3>
          <p className={styles.sectionBody}>{finding.whyItMatters}</p>
        </div>

        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>How to fix</h3>
          <p className={styles.sectionBody}>{finding.remediation}</p>
        </div>

        {isHeuristic ? (
          <div className={styles.heuristicNote}>
            <strong>Heuristic notice:</strong> Source-format flags (<code>HASH_CUT</code> and{' '}
            <code>WHITESPACE</code>) are derived locally as warnings/information and may reflect
            intentional formatting.
          </div>
        ) : null}

        {projectId ? (
          <section className={styles.waiverBox} aria-label="Self-lapsing waiver">
            <h3 className={styles.sectionTitle}>Fingerprint-bound waiver</h3>
            {finding.waived && activeWaiver ? (
              <>
                <p className={styles.sectionBody}>
                  Active reason: <strong>{activeWaiver.reason}</strong>
                </p>
                <p className={styles.waiverHint}>
                  Bound to fingerprint{' '}
                  <code className="mono">{finding.fingerprint.slice(0, 28)}...</code>.
                  Automatically lapses if the value seal or finding state changes.
                </p>
                <div>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    disabled={busy}
                    onClick={handleRevokeWaiver}
                  >
                    <ShieldOff size={15} aria-hidden="true" />
                    <span>{busy ? 'Revoking...' : 'Revoke waiver'}</span>
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={handleCreateWaiver} className={styles.waiverForm}>
                <p className={styles.waiverHint}>
                  Suppresses only this exact finding fingerprint. Any change to the variable value or
                  seal automatically invalidates the waiver.
                </p>
                <label htmlFor="waiver-reason-input" className="srOnly">
                  Waiver reason
                </label>
                <input
                  id="waiver-reason-input"
                  className={styles.input}
                  type="text"
                  required
                  minLength={3}
                  maxLength={300}
                  placeholder="Reason (e.g. Temporary loopback tunnel during cutover)"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                {error ? (
                  <div className={styles.errorBox} role="alert">
                    {error}
                  </div>
                ) : null}
                <div>
                  <button type="submit" className={styles.secondaryBtn} disabled={busy}>
                    <ShieldOff size={15} aria-hidden="true" />
                    <span>{busy ? 'Saving waiver...' : 'Waive exact finding'}</span>
                  </button>
                </div>
              </form>
            )}
          </section>
        ) : null}

        <div>
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => onEditRule(finding.variableName)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>Edit rule for {finding.variableName}</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
