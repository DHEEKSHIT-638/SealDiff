import { useEffect, useState } from 'react';
import { VARIABLE_NAME_REGEX } from '@sealdiff/core';
import { rulesApi } from '../../lib/apiClient.js';
import styles from './RuleEditorModal.module.css';

export function RuleEditorModal({ projectId, environments, initialRule, onClose, onSaved }) {
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);
  const isNew = !initialRule?.variableName;
  const [variableName, setVariableName] = useState(initialRule?.variableName || '');
  const [relation, setRelation] = useState(initialRule?.relation || 'any');
  const [requiredIn, setRequiredIn] = useState(
    () =>
      new Set(
        initialRule?.requiredIn
          ? initialRule.requiredIn
          : environments.map((env) => env.id)
      )
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function toggleEnv(envId) {
    setRequiredIn((prev) => {
      const next = new Set(prev);
      if (next.has(envId)) {
        next.delete(envId);
      } else {
        next.add(envId);
      }
      return next;
    });
  }

  async function handleSave(event) {
    event.preventDefault();
    setError('');
    const trimmed = variableName.trim();
    if (!VARIABLE_NAME_REGEX.test(trimmed)) {
      setError('Variable name must match ^[A-Za-z_][A-Za-z0-9_]{0,127}$.');
      return;
    }

    setBusy(true);
    try {
      await rulesApi.upsert(projectId, trimmed, {
        requiredIn: Array.from(requiredIn),
        relation
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save rule.');
      setBusy(false);
    }
  }

  async function handleResetDefault() {
    setError('');
    setBusy(true);
    try {
      await rulesApi.remove(projectId, variableName.trim());
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove custom rule.');
      setBusy(false);
    }
  }

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="rule-editor-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className={styles.modal}>
        <header className={styles.header}>
          <h2 id="rule-editor-title" className={styles.title}>
            {isNew ? 'Add variable rule' : `Edit rule — ${variableName}`}
          </h2>
          <button type="button" className={styles.closeBtn} onClick={onClose}>
            Cancel
          </button>
        </header>

        <form className={styles.form} onSubmit={handleSave}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="rule-var-name">
              Variable name
            </label>
            <input
              id="rule-var-name"
              className={`${styles.input} mono`}
              type="text"
              required
              disabled={!isNew}
              placeholder="e.g. JWT_SECRET"
              value={variableName}
              onChange={(e) => setVariableName(e.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="rule-relation">
              Cross-environment seal relation
            </label>
            <select
              id="rule-relation"
              className={styles.select}
              value={relation}
              onChange={(e) => setRelation(e.target.value)}
            >
              <option value="any">any — allow independent values (still checks secret sharing)</option>
              <option value="match">match — seals must match across uploaded environments</option>
              <option value="differ">differ — seals in protected environments must be unique</option>
            </select>
          </div>

          <fieldset className={styles.checkboxGroup}>
            <legend className={styles.label}>Required in environments</legend>
            {environments.map((env) => (
              <label key={env.id} className={styles.checkboxItem}>
                <input
                  type="checkbox"
                  checked={requiredIn.has(env.id)}
                  onChange={() => toggleEnv(env.id)}
                />
                <span>
                  {env.name} {env.protected ? '(protected)' : ''}
                </span>
              </label>
            ))}
          </fieldset>

          {error ? (
            <div className={styles.errorBox} role="alert">
              {error}
            </div>
          ) : null}

          <div className={styles.actions}>
            {!isNew && !initialRule?.isDefault ? (
              <button
                type="button"
                className={styles.dangerBtn}
                disabled={busy}
                onClick={handleResetDefault}
              >
                Reset to default
              </button>
            ) : (
              <span />
            )}

            <button type="submit" className={styles.primaryBtn} disabled={busy}>
              {busy ? 'Saving...' : 'Save rule'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
