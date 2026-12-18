import { useState } from 'react';
import { SlidersHorizontal, Upload } from 'lucide-react';
import { MAX_FILE_BYTES } from '@sealdiff/core';
import { SealGlyph } from '../../components/SealGlyph.jsx';
import { StatusStamp } from '../../components/StatusStamp.jsx';
import styles from './EnvironmentMatrix.module.css';

export function EnvironmentMatrix({
  environments,
  rows,
  isUnlocked,
  onSelectFile,
  onFileError,
  onOpenFinding,
  onEditRule
}) {
  const [dragEnvId, setDragEnvId] = useState(null);

  async function processFile(env, file) {
    if (!file) return;
    if (!isUnlocked) {
      onFileError('Unlock this project with its sdl1_ key before reading an .env file.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      onFileError(`File exceeds the ${MAX_FILE_BYTES / 1024} KB local size limit.`);
      return;
    }
    const text = await file.text();
    onSelectFile(env, text);
  }

  return (
    <div className={styles.tableScroll}>
      <table className={styles.table}>
        <caption className="srOnly">
          Environment configuration matrix comparing seals and findings across environments
        </caption>
        <thead>
          <tr>
            <th scope="col" className={styles.varHeaderCell}>
              Variable &amp; Rule
            </th>
            {environments.map((env) => (
              <th key={env.environmentId} scope="col">
                <div className={styles.envHeader}>
                  <div className={styles.envTitleRow}>
                    <span className={styles.envName}>{env.name}</span>
                    {env.protected ? (
                      <span className={styles.protectedBadge}>Protected</span>
                    ) : null}
                  </div>

                  <div>
                    <StatusStamp
                      status={env.hasSnapshot ? env.verdict : 'NO_FILE'}
                      text={env.statusLabel}
                    />
                  </div>

                  <div className={styles.counts}>
                    {env.hasSnapshot
                      ? `${env.blockerCount} blockers · ${env.warningCount} warnings`
                      : 'Upload an .env file locally'}
                  </div>

                  <div
                    className={`${styles.dropZone} ${
                      dragEnvId === env.environmentId ? styles.dropZoneActive : ''
                    }`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (isUnlocked) setDragEnvId(env.environmentId);
                    }}
                    onDragLeave={() => setDragEnvId(null)}
                    onDrop={async (e) => {
                      e.preventDefault();
                      setDragEnvId(null);
                      const file = e.dataTransfer?.files?.[0];
                      await processFile(
                        { id: env.environmentId, name: env.name },
                        file
                      );
                    }}
                  >
                    <label
                      className={`${styles.uploadLabel} ${
                        !isUnlocked ? styles.uploadLabelDisabled : ''
                      }`}
                    >
                      <Upload size={14} aria-hidden="true" />
                      <span>Select .env</span>
                      <input
                        type="file"
                        className="srOnly"
                        disabled={!isUnlocked}
                        aria-label={`Select .env file for ${env.name}`}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          await processFile(
                            { id: env.environmentId, name: env.name },
                            file
                          );
                        }}
                      />
                    </label>
                    <span className={styles.dropHint}>
                      {isUnlocked ? 'or drag & drop here' : 'Unlock key first'}
                    </span>
                  </div>
                </div>
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={environments.length + 1} className={styles.emptyMatrix}>
                No variables sealed yet. Unlock the project key above and select an{' '}
                <code>.env</code> file for any environment to inspect the Glass Envelope.
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.variableName}>
                <th scope="row">
                  <div className={styles.varRowHead}>
                    <span className={styles.varName}>{row.variableName}</span>
                    <button
                      type="button"
                      className={styles.ruleBtn}
                      onClick={() => onEditRule(row.rule)}
                    >
                      <SlidersHorizontal size={13} aria-hidden="true" />
                      <span>Rule</span>
                    </button>
                  </div>
                  <div className={styles.ruleMeta}>
                    Relation: <strong>{row.rule.relation}</strong>
                    {row.rule.isDefault ? ' (default)' : ' (custom)'}
                  </div>
                </th>

                {environments.map((env) => {
                  const cell = row.cells[env.environmentId];
                  if (!cell || !cell.hasSnapshot) {
                    return (
                      <td key={env.environmentId}>
                        <span className={styles.mutedText}>No file yet</span>
                      </td>
                    );
                  }

                  return (
                    <td key={env.environmentId}>
                      <div className={styles.cellStack}>
                        {cell.present ? (
                          <SealGlyph seal={cell.seal} />
                        ) : (
                          <span className={styles.mutedText}>
                            {cell.findings.length > 0 ? 'Absent' : 'Not required'}
                          </span>
                        )}

                        {cell.findings.map((finding) => (
                          <button
                            key={`${finding.code}-${finding.fingerprint}`}
                            type="button"
                            className={`${styles.findingBtn} ${
                              finding.waived
                                ? styles.findingWAIVED
                                : styles[`finding${finding.severity}`]
                            }`}
                            onClick={() => onOpenFinding(finding)}
                          >
                            <span>
                              {finding.waived
                                ? `WAIVED: ${finding.code}`
                                : `${finding.severity}: ${finding.code}`}
                            </span>
                          </button>
                        ))}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
