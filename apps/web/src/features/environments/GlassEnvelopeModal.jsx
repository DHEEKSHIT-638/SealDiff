import { useEffect, useState } from 'react';
import { Send, ShieldCheck, X } from 'lucide-react';
import { snapshotsApi } from '../../lib/apiClient.js';
import { prepareGlassEnvelope } from './prepareGlassEnvelope.js';
import styles from './GlassEnvelopeModal.module.css';

export function GlassEnvelopeModal({ projectId, environment, keyBytes, rawText, onClose, onUploaded }) {
  const [state, setState] = useState({
    forProjectId: null,
    forKeyBytes: null,
    forRawText: null,
    prepared: null,
    parseError: ''
  });
  const [uploadError, setUploadError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    prepareGlassEnvelope({ projectId, keyBytes, text: rawText })
      .then((result) => {
        if (active) {
          setState({
            forProjectId: projectId,
            forKeyBytes: keyBytes,
            forRawText: rawText,
            prepared: result,
            parseError: ''
          });
        }
      })
      .catch((err) => {
        if (active) {
          setState({
            forProjectId: projectId,
            forKeyBytes: keyBytes,
            forRawText: rawText,
            prepared: null,
            parseError: err instanceof Error ? err.message : 'Unable to parse file locally.'
          });
        }
      });

    return () => {
      active = false;
    };
  }, [projectId, keyBytes, rawText]);

  const isCurrent =
    state.forProjectId === projectId &&
    state.forKeyBytes === keyBytes &&
    state.forRawText === rawText;
  const prepared = isCurrent ? state.prepared : null;
  const parseError = isCurrent ? state.parseError : '';

  async function handleConfirmUpload() {
    if (!prepared || !isCurrent || submitting) return;
    setUploadError('');
    setSubmitting(true);
    try {
      await snapshotsApi.upload(projectId, environment.id, prepared.safePayload);
      onUploaded();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
      setSubmitting(false);
    }
  }

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="glass-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.modal}>
        <header className={styles.header}>
          <div>
            <h2 id="glass-title" className={styles.title}>
              Glass Envelope — {environment.name}
            </h2>
            <p className={styles.subtitle}>
              Inspect the exact JSON payload before sending. Raw values and filenames never leave
              this tab.
            </p>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose}>
            <X size={16} aria-hidden="true" />
            <span>Cancel</span>
          </button>
        </header>

        {parseError ? (
          <div className={styles.errorBox} role="alert">
            {parseError}
          </div>
        ) : null}

        {uploadError ? (
          <div className={styles.errorBox} role="alert">
            {uploadError}
          </div>
        ) : null}

        {prepared ? (
          <div className={styles.split}>
            <section className={styles.pane} aria-label="Local file preview">
              <div className={styles.paneHeader}>
                <h3 className={styles.paneTitle}>
                  Local parsed values ({prepared.localRows.length})
                </h3>
                <span className={styles.localBadge}>LOCAL ONLY — NEVER SENT</span>
              </div>
              <div className={styles.paneBody}>
                {prepared.localRows.length === 0 ? (
                  <p>No variables parsed in this file.</p>
                ) : (
                  <table className={styles.localTable}>
                    <thead>
                      <tr>
                        <th scope="col">Variable</th>
                        <th scope="col">Local value</th>
                        <th scope="col">Flags</th>
                      </tr>
                    </thead>
                    <tbody>
                      {prepared.localRows.map((row) => {
                        const activeFlags = Object.entries(row.flags)
                          .filter(([, val]) => val)
                          .map(([flagName]) => flagName);
                        return (
                          <tr key={row.name}>
                            <td className="mono">{row.name}</td>
                            <td className={styles.valueCell}>
                              {row.value === '' ? <em>(empty)</em> : row.value}
                            </td>
                            <td>
                              <div className={styles.flagList}>
                                {activeFlags.length === 0 ? (
                                  <span>—</span>
                                ) : (
                                  activeFlags.map((f) => (
                                    <span key={f} className={styles.flagPill}>
                                      {f}
                                    </span>
                                  ))
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            <section className={styles.pane} aria-label="Exact outgoing JSON payload">
              <div className={styles.paneHeader}>
                <h3 className={styles.paneTitle}>Exact outgoing JSON payload</h3>
                <span className={styles.safeBadge}>SEALS &amp; METADATA ONLY</span>
              </div>
              <div className={styles.paneBody}>
                <div className={styles.proofBar}>
                  <span className="tabular">
                    {prepared.safePayload?.entries?.length ?? 0} sealed variables · 0 raw values ·{' '}
                    {(JSON.stringify(prepared.safePayload).length / 1024).toFixed(1)} KB
                  </span>
                  <button
                    type="button"
                    className={styles.copyBtn}
                    onClick={() => {
                      navigator.clipboard?.writeText(JSON.stringify(prepared.safePayload, null, 2));
                    }}
                  >
                    Copy JSON
                  </button>
                </div>
                <pre className={styles.jsonPre} data-testid="glass-outgoing-json">
                  {JSON.stringify(prepared.safePayload, null, 2)}
                </pre>
              </div>
            </section>
          </div>
        ) : !parseError ? (
          <div className={styles.statusBox} role="status">
            Parsing and sealing locally in browser memory...
          </div>
        ) : null}

        <footer className={styles.footer}>
          <span className={styles.footerNote}>
            <ShieldCheck size={16} aria-hidden="true" />
            <span>
              Destination: <code>POST /api/v1/projects/.../snapshots</code>
            </span>
          </span>
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={!prepared || Boolean(parseError) || submitting}
            onClick={handleConfirmUpload}
          >
            <Send size={16} aria-hidden="true" />
            <span>{submitting ? 'Uploading seals...' : 'Confirm & Seal Upload'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
