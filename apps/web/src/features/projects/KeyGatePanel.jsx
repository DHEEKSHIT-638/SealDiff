import { useState } from 'react';
import { Copy, Eye, EyeOff, KeyRound, Lock, ShieldCheck, Unlock } from 'lucide-react';
import { projectsApi } from '../../lib/apiClient.js';
import {
  clearProjectKey,
  generateKeyForProject,
  setInMemoryProjectKey,
  unlockProjectWithKey
} from '../../lib/keyStore.js';
import { StatusStamp } from '../../components/StatusStamp.jsx';
import styles from './KeyGatePanel.module.css';

export function KeyGatePanel({ project, isUnlocked, onProjectUpdated }) {
  const [generated, setGenerated] = useState(null);
  const [savedChecked, setSavedChecked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pastedKey, setPastedKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleGenerateKey() {
    setError('');
    setCopied(false);
    setSavedChecked(false);
    const next = await generateKeyForProject(project.id);
    setGenerated(next);
  }

  async function handleCopyGenerated() {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(generated.rawKey);
      setCopied(true);
    } catch {
      setError('Clipboard unavailable; please select and copy the key manually.');
    }
  }

  async function handleCommitKeyCheck() {
    if (!generated || !savedChecked) return;
    setError('');
    setBusy(true);
    try {
      const res = await projectsApi.initKeyCheck(project.id, {
        keyCheck: generated.keyCheck
      });
      setInMemoryProjectKey(project.id, generated.keyBytes);
      setGenerated(null);
      onProjectUpdated(res.project);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize key verifier.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlock(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await unlockProjectWithKey(project.id, pastedKey, project.keyCheck);
      setPastedKey('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wrong project key');
    } finally {
      setBusy(false);
    }
  }

  if (project.status === 'key_setup_pending') {
    return (
      <section className={styles.panel} aria-labelledby="key-setup-title">
        <div className={styles.row}>
          <div className={styles.titleGroup}>
            <KeyRound size={20} aria-hidden="true" />
            <div>
              <h2 id="key-setup-title" className={styles.title}>
                One-time project key setup
              </h2>
              <p className={styles.submeta}>
                {generated
                  ? 'Step 2 of 2: Save your sdl1_ key outside Sealdiff, then register the verifier'
                  : 'Step 1 of 2: Generate a 256-bit HMAC key locally in browser memory'}
              </p>
            </div>
          </div>
          <StatusStamp status="WARN" text="Key setup required" />
        </div>

        <p className={styles.hint}>
          Generate a 256-bit project key in your browser. Only the HMAC verifier (
          <code>keyCheck</code>) is sent to the server. Sealdiff never stores or recovers the key.
        </p>

        {!generated ? (
          <div>
            <button type="button" className={styles.primaryBtn} onClick={handleGenerateKey}>
              <KeyRound size={16} aria-hidden="true" />
              <span>Generate 256-bit project key</span>
            </button>
          </div>
        ) : (
          <>
            <div className={styles.keyRevealBox}>
              <code className={styles.keyCode} data-testid="generated-project-key">
                {generated.rawKey}
              </code>
              <button type="button" className={styles.secondaryBtn} onClick={handleCopyGenerated}>
                <Copy size={16} aria-hidden="true" />
                <span>{copied ? 'Copied' : 'Copy key'}</span>
              </button>
            </div>

            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={savedChecked}
                onChange={(e) => setSavedChecked(e.target.checked)}
              />
              <span>
                I have saved this key outside Sealdiff. I understand it cannot be recovered if lost.
              </span>
            </label>

            <div>
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={!savedChecked || busy}
                onClick={handleCommitKeyCheck}
              >
                <ShieldCheck size={16} aria-hidden="true" />
                <span>{busy ? 'Initializing...' : 'Initialize key verifier'}</span>
              </button>
            </div>
          </>
        )}

        {error ? (
          <div className={styles.errorBox} role="alert">
            {error}
          </div>
        ) : null}
      </section>
    );
  }

  if (!isUnlocked) {
    return (
      <section className={styles.panel} aria-labelledby="key-unlock-title">
        <div className={styles.row}>
          <div className={styles.titleGroup}>
            <Lock size={20} aria-hidden="true" />
            <div>
              <h2 id="key-unlock-title" className={styles.title}>
                Key not loaded in this tab
              </h2>
              <p className={styles.submeta}>
                Verified offline against stored keyCheck; never persisted across reloads
              </p>
            </div>
          </div>
          <StatusStamp status="WARN" text="Locked in tab" />
        </div>

        <p className={styles.hint}>
          Paste your <code>sdl1_</code> project key to unlock local parsing and HMAC sealing in tab
          memory. Verified locally against the stored verifier; the key is never transmitted.
        </p>

        <form className={styles.unlockForm} onSubmit={handleUnlock}>
          <label htmlFor="unlock-key-input" className="srOnly">
            Project key
          </label>
          <input
            id="unlock-key-input"
            className={styles.input}
            type={showKey ? 'text' : 'password'}
            placeholder="sdl1_..."
            autoComplete="off"
            spellCheck={false}
            required
            value={pastedKey}
            onChange={(e) => setPastedKey(e.target.value)}
          />
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => setShowKey((prev) => !prev)}
            aria-label={showKey ? 'Hide project key' : 'Show project key'}
          >
            {showKey ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            <span>{showKey ? 'Hide' : 'Show'}</span>
          </button>
          <button type="submit" className={styles.primaryBtn} disabled={busy}>
            <Unlock size={16} aria-hidden="true" />
            <span>{busy ? 'Verifying...' : 'Unlock project'}</span>
          </button>
        </form>

        {error ? (
          <div className={styles.errorBox} role="alert">
            {error}
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section className={`${styles.panel} ${styles.panelUnlocked}`} aria-label="Project key status">
      <div className={styles.row}>
        <div className={styles.titleGroup}>
          <Unlock size={18} className={styles.unlockedIcon} aria-hidden="true" />
          <div>
            <div className={styles.unlockedHeadingRow}>
              <span className={styles.title}>Unlocked in tab memory only</span>
              <StatusStamp status="PASS" text="Ready to seal locally" />
            </div>
            <p className={styles.submeta}>
              Not written to localStorage, sessionStorage, cookies, IndexedDB, or URLs
            </p>
          </div>
        </div>
        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={() => clearProjectKey(project.id)}
        >
          <Lock size={16} aria-hidden="true" />
          <span>Lock project / clear key</span>
        </button>
      </div>
    </section>
  );
}
