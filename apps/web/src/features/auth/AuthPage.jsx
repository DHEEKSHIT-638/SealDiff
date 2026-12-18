import { useState } from 'react';
import { LockKeyhole, ShieldAlert, Eye } from 'lucide-react';
import { authApi } from '../../lib/apiClient.js';
import styles from './AuthPage.module.css';

export function AuthPage({ sessionNotice, onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result =
        mode === 'register'
          ? await authApi.register({ name, email, password })
          : await authApi.login({ email, password });
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.layout}>
      <section className={styles.intro} aria-labelledby="auth-intro-title">
        <p className={styles.eyebrow}>Zero-Secret Configuration Verification</p>
        <h1 id="auth-intro-title" className={styles.heading}>
          Find the configuration difference that could break production, without sending anyone your
          secrets
        </h1>
        <p className={styles.subtitle}>
          Sealdiff parses <code>.env</code> files in browser memory, derives project-scoped
          HMAC-SHA-256 seals, and checks Local, Staging, and Production drift against a fail-closed
          release gate.
        </p>

        <div className={styles.envelopeSpec} aria-label="Browser to server security boundary">
          <div className={styles.specCol}>
            <div className={styles.specHeader}>
              <span className={styles.specBadgeLocal}>Stays in browser tab</span>
            </div>
            <pre className={styles.specCode}>
              <code>{`JWT_SECRET=sk_live_98a7f...
DATABASE_URL=postgres://prod...
Project key: sdl1_8f3a...`}</code>
            </pre>
          </div>
          <div className={styles.specDivider} aria-hidden="true">
            <span>HMAC-SHA-256</span>
            <span className={styles.specArrow}>-&gt;</span>
          </div>
          <div className={styles.specCol}>
            <div className={styles.specHeader}>
              <span className={styles.specBadgeSafe}>Sent in JSON envelope</span>
            </div>
            <pre className={styles.specCode}>
              <code>{`{
  "keyName": "JWT_SECRET",
  "valueHmac": "c49e1b...f08a",
  "flags": ["present", "long"]
}`}</code>
            </pre>
          </div>
        </div>

        <ul className={styles.guarantees}>
          <li className={styles.guaranteeItem}>
            <LockKeyhole className={styles.guaranteeIcon} size={18} aria-hidden="true" />
            <span>
              <strong>Tab-memory project keys:</strong> keys stay in browser memory only and are
              never stored in cookies, localStorage, or sent to the API.
            </span>
          </li>
          <li className={styles.guaranteeItem}>
            <Eye className={styles.guaranteeIcon} size={18} aria-hidden="true" />
            <span>
              <strong>Glass Envelope preview:</strong> inspect the exact outgoing JSON payload
              beside your local parsed file before every upload.
            </span>
          </li>
          <li className={styles.guaranteeItem}>
            <ShieldAlert className={styles.guaranteeIcon} size={18} aria-hidden="true" />
            <span>
              <strong>Fail-closed verdicts:</strong> protected environments default to HOLD until
              every blocking finding is resolved.
            </span>
          </li>
        </ul>
      </section>

      <section className={styles.card} aria-label="Account access">
        {sessionNotice ? (
          <div className={styles.noticeBox} role="status">
            {sessionNotice}
          </div>
        ) : null}

        <div className={styles.tabs} role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`${styles.tabBtn} ${mode === 'login' ? styles.tabActive : ''}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`${styles.tabBtn} ${mode === 'register' ? styles.tabActive : ''}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Register
          </button>
        </div>

        <form className={styles.form} onSubmit={handleSubmit}>
          {mode === 'register' ? (
            <div className={styles.field}>
              <label className={styles.label} htmlFor="auth-name">
                Full name
              </label>
              <input
                id="auth-name"
                className={styles.input}
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          ) : null}

          <div className={styles.field}>
            <label className={styles.label} htmlFor="auth-email">
              Email address
            </label>
            <input
              id="auth-email"
              className={styles.input}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="auth-password">
              Password {mode === 'register' ? '(min 8 characters)' : ''}
            </label>
            <input
              id="auth-password"
              className={styles.input}
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              required
              minLength={mode === 'register' ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error ? (
            <div className={styles.errorBox} role="alert">
              {error}
            </div>
          ) : null}

          <button type="submit" className={styles.submitBtn} disabled={submitting}>
            {submitting
              ? mode === 'register'
                ? 'Creating account...'
                : 'Signing in...'
              : mode === 'register'
                ? 'Create account'
                : 'Sign in'}
          </button>
        </form>
      </section>
    </div>
  );
}
