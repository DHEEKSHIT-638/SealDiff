import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Copy, KeySquare, Plus } from 'lucide-react';
import { tokensApi } from '../../lib/apiClient.js';
import { StatusStamp } from '../../components/StatusStamp.jsx';
import styles from './CiTokensPanel.module.css';

export function CiTokensPanel({ project }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [selectedEnvIds, setSelectedEnvIds] = useState(() => {
    const prod = project.environments.find((e) => e.protected) || project.environments[0];
    return prod ? new Set([prod.id]) : new Set();
  });
  const [revealedToken, setRevealedToken] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const tokensQuery = useQuery({
    queryKey: ['tokens', project.id],
    queryFn: () => tokensApi.list(project.id)
  });

  const createMutation = useMutation({
    mutationFn: (payload) => tokensApi.create(project.id, payload),
    onSuccess: (res) => {
      setName('');
      setError('');
      setCopied(false);
      setRevealedToken(res.token);
      queryClient.invalidateQueries({ queryKey: ['tokens', project.id] });
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Unable to create CI token.');
    }
  });

  const revokeMutation = useMutation({
    mutationFn: (tokenId) => tokensApi.revoke(project.id, tokenId),
    onSuccess: () => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['tokens', project.id] });
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Unable to revoke CI token.');
    }
  });

  function toggleEnv(envId) {
    setSelectedEnvIds((prev) => {
      const next = new Set(prev);
      if (next.has(envId)) {
        next.delete(envId);
      } else {
        next.add(envId);
      }
      return next;
    });
  }

  function handleCreate(event) {
    event.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Token name is required.');
      return;
    }
    const existingEnvIds = new Set((project.environments || []).map((env) => env.id));
    const validEnvIds = Array.from(selectedEnvIds).filter((id) => existingEnvIds.has(id));
    if (validEnvIds.length === 0) {
      setError('Select at least one environment.');
      return;
    }
    createMutation.mutate({
      name: name.trim(),
      allowedEnvironmentIds: validEnvIds
    });
  }

  async function handleCopy() {
    if (!revealedToken) return;
    try {
      await navigator.clipboard.writeText(revealedToken);
      setCopied(true);
    } catch {
      setError('Clipboard unavailable; please copy the token manually.');
    }
  }

  const envNameById = new Map(project.environments.map((e) => [e.id, e.name]));
  const tokens = tokensQuery.data?.tokens || [];

  return (
    <section className={styles.panel} aria-labelledby="ci-tokens-heading">
      <div className={styles.header}>
        <div>
          <h2 id="ci-tokens-heading" className={styles.title}>
            <KeySquare size={18} aria-hidden="true" />
            <span>CI Release Gate Tokens</span>
          </h2>
          <p className={styles.hint}>
            Project-scoped tokens (<code>gate:check</code>) let <code>sealdiff check</code> verify a
            candidate <code>.env</code> in CI without uploading raw values. Plaintext tokens are
            displayed once and stored only as SHA-256 hashes.
          </p>
        </div>
      </div>

      {revealedToken ? (
        <div className={styles.revealBox} role="status">
          <strong>Save this CI token now — it will never be shown again:</strong>
          <div className={styles.tokenRow}>
            <code className={styles.tokenCode} data-testid="revealed-ci-token">
              {revealedToken}
            </code>
            <button type="button" className={styles.secondaryBtn} onClick={handleCopy}>
              <Copy size={16} aria-hidden="true" />
              <span>{copied ? 'Copied' : 'Copy token'}</span>
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setRevealedToken('')}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      <form className={styles.form} onSubmit={handleCreate}>
        <div className={styles.formRow}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="ci-token-name">
              Token label
            </label>
            <input
              id="ci-token-name"
              className={styles.input}
              type="text"
              placeholder="e.g. github-actions-prod"
              maxLength={80}
              disabled={project.status !== 'ready'}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className={styles.primaryBtn}
            disabled={project.status !== 'ready' || createMutation.isPending}
          >
            <Plus size={16} aria-hidden="true" />
            <span>{createMutation.isPending ? 'Generating...' : 'Create CI token'}</span>
          </button>
        </div>

        <div className={styles.envChecks}>
          <span className={styles.label}>Allowed environments:</span>
          {project.environments.map((env) => (
            <label key={env.id} className={styles.checkLabel}>
              <input
                type="checkbox"
                checked={selectedEnvIds.has(env.id)}
                disabled={project.status !== 'ready'}
                onChange={() => toggleEnv(env.id)}
              />
              <span>{env.name}</span>
            </label>
          ))}
        </div>
      </form>

      {error ? (
        <div className={styles.errorBox} role="alert">
          {error}
        </div>
      ) : null}

      {tokensQuery.isLoading ? (
        <p className={styles.hint}>Loading CI tokens...</p>
      ) : tokens.length === 0 ? (
        <p className={styles.hint}>No CI tokens created yet.</p>
      ) : (
        <ul className={styles.list}>
          {tokens.map((tok) => (
            <li key={tok.id} className={styles.item}>
              <div>
                <strong>{tok.name}</strong>{' '}
                {tok.revokedAt ? (
                  <StatusStamp status="HOLD" text="Revoked" />
                ) : (
                  <StatusStamp status="PASS" text="Active" />
                )}
                <div className={styles.hint}>
                  Environments:{' '}
                  {tok.allowedEnvironmentIds
                    .map((id) => envNameById.get(id) || id)
                    .join(', ')}{' '}
                  · Last used:{' '}
                  {tok.lastUsedAt ? new Date(tok.lastUsedAt).toLocaleString() : 'Never'}
                </div>
              </div>

              {!tok.revokedAt ? (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={revokeMutation.isPending}
                  onClick={() => revokeMutation.mutate(tok.id)}
                >
                  <Ban size={14} aria-hidden="true" />
                  <span>Revoke</span>
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <pre className={styles.cliSnippet}>
        {`SEALDIFF_URL=https://your-sealdiff-host SEALDIFF_TOKEN=<token> SEALDIFF_KEY=<sdl1_key> \\\n  npx sealdiff check --env production --file ./production.env`}
      </pre>
    </section>
  );
}
