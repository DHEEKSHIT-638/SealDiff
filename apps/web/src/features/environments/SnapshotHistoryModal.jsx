import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History, X } from 'lucide-react';
import { snapshotsApi } from '../../lib/apiClient.js';
import { SealGlyph } from '../../components/SealGlyph.jsx';
import { StatusStamp } from '../../components/StatusStamp.jsx';
import styles from './SnapshotHistoryModal.module.css';

function computeSnapshotDiff(olderSnap, newerSnap) {
  if (!newerSnap) return [];
  const oldMap = new Map((olderSnap?.entries || []).map((e) => [e.name, e]));
  const newMap = new Map((newerSnap.entries || []).map((e) => [e.name, e]));
  const names = Array.from(new Set([...oldMap.keys(), ...newMap.keys()])).sort();

  return names.map((name) => {
    const before = oldMap.get(name) || null;
    const after = newMap.get(name) || null;
    let change = 'UNCHANGED';
    if (!before && after) change = 'ADDED';
    else if (before && !after) change = 'REMOVED';
    else if (before && after && before.seal !== after.seal) change = 'CHANGED';

    return { name, before, after, change };
  });
}

const CHANGE_STATUS = {
  ADDED: { status: 'PASS', label: 'Added' },
  REMOVED: { status: 'HOLD', label: 'Removed' },
  CHANGED: { status: 'WARN', label: 'Seal changed' },
  UNCHANGED: { status: 'INFO', label: 'Unchanged' }
};

export function SnapshotHistoryModal({ projectId, environments, onClose }) {
  const [envId, setEnvId] = useState(() => environments[0]?.id || '');
  const [newerId, setNewerId] = useState('');
  const [olderId, setOlderId] = useState('');

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const historyQuery = useQuery({
    queryKey: ['snapshot-history', projectId, envId],
    queryFn: () => snapshotsApi.history(projectId, envId),
    enabled: Boolean(envId)
  });

  const snapshots = useMemo(() => historyQuery.data?.snapshots || [], [historyQuery.data]);
  const selectedNewer =
    snapshots.find((s) => s.id === newerId) || snapshots[0] || null;
  const selectedOlder =
    snapshots.find((s) => s.id === olderId) || snapshots[1] || null;

  const diffRows = useMemo(
    () => computeSnapshotDiff(selectedOlder, selectedNewer),
    [selectedOlder, selectedNewer]
  );

  const summary = useMemo(() => {
    const counts = { ADDED: 0, CHANGED: 0, REMOVED: 0, UNCHANGED: 0 };
    for (const row of diffRows) {
      counts[row.change] = (counts[row.change] || 0) + 1;
    }
    return counts;
  }, [diffRows]);

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.modal}>
        <header className={styles.header}>
          <div className={styles.titleGroup}>
            <History size={18} aria-hidden="true" />
            <h2 id="history-title" className={styles.title}>
              Snapshot History &amp; Seal Diff
            </h2>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose}>
            <X size={16} aria-hidden="true" />
            <span>Close</span>
          </button>
        </header>

        <div className={styles.controls}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="hist-env">
              Environment
            </label>
            <select
              id="hist-env"
              className={styles.select}
              value={envId}
              onChange={(e) => {
                setEnvId(e.target.value);
                setNewerId('');
                setOlderId('');
              }}
            >
              {environments.map((env) => (
                <option key={env.id} value={env.id}>
                  {env.name}
                </option>
              ))}
            </select>
          </div>

          {snapshots.length > 0 ? (
            <>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="hist-newer">
                  Target snapshot
                </label>
                <select
                  id="hist-newer"
                  className={styles.select}
                  value={selectedNewer?.id || ''}
                  onChange={(e) => setNewerId(e.target.value)}
                >
                  {snapshots.map((snap, idx) => (
                    <option key={snap.id} value={snap.id}>
                      {idx === 0 ? 'Latest · ' : ''}
                      {new Date(snap.createdAt).toLocaleString()} ({snap.source})
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="hist-older">
                  Baseline snapshot
                </label>
                <select
                  id="hist-older"
                  className={styles.select}
                  value={selectedOlder?.id || ''}
                  onChange={(e) => setOlderId(e.target.value)}
                >
                  <option value="">None (inspect single snapshot)</option>
                  {snapshots.map((snap) => (
                    <option key={snap.id} value={snap.id}>
                      {new Date(snap.createdAt).toLocaleString()} ({snap.source})
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : null}
        </div>

        <div className={styles.body}>
          {historyQuery.isLoading ? (
            <p className={styles.hint} role="status">
              Loading append-only snapshot history...
            </p>
          ) : historyQuery.isError ? (
            <p className={styles.hint} role="alert">
              {historyQuery.error instanceof Error
                ? historyQuery.error.message
                : 'Unable to load snapshot history.'}
            </p>
          ) : snapshots.length === 0 ? (
            <p className={styles.hint}>
              No snapshots recorded for this environment yet.
            </p>
          ) : (
            <>
              <div className={styles.summaryRow}>
                <p className={styles.hint}>
                  Showing <span className="tabular">{snapshots.length}</span> immutable
                  snapshot(s). Comparisons use HMAC seals only; raw values are never stored or
                  displayed in history.
                </p>
                <span className={`${styles.summaryPill} tabular`}>
                  {summary.ADDED} added · {summary.CHANGED} changed · {summary.REMOVED} removed ·{' '}
                  {summary.UNCHANGED} unchanged
                </span>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Variable</th>
                      <th scope="col">Change</th>
                      <th scope="col">Baseline seal</th>
                      <th scope="col">Target seal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diffRows.map((row) => {
                      const badge = CHANGE_STATUS[row.change];
                      return (
                        <tr key={row.name}>
                          <td className="mono">{row.name}</td>
                          <td>
                            <StatusStamp status={badge.status} text={badge.label} />
                          </td>
                          <td>{row.before ? <SealGlyph seal={row.before.seal} /> : '—'}</td>
                          <td>{row.after ? <SealGlyph seal={row.after.seal} /> : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
