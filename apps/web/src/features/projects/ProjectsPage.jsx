import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, FolderPlus, RefreshCw } from 'lucide-react';
import { projectsApi } from '../../lib/apiClient.js';
import { StatusStamp } from '../../components/StatusStamp.jsx';
import styles from './ProjectsPage.module.css';

export function ProjectsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [formError, setFormError] = useState('');

  const projectsQuery = useQuery({
    queryKey: ['projects'],
    queryFn: projectsApi.list
  });

  const createMutation = useMutation({
    mutationFn: (projectName) => projectsApi.create({ name: projectName }),
    onSuccess: () => {
      setName('');
      setFormError('');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to create project.');
    }
  });

  function handleCreate(event) {
    event.preventDefault();
    setFormError('');
    if (!name.trim()) {
      setFormError('Project name is required.');
      return;
    }
    createMutation.mutate(name.trim());
  }

  const projects = projectsQuery.data?.projects || [];

  return (
    <section aria-labelledby="projects-heading">
      <div className={styles.header}>
        <div>
          <h1 id="projects-heading" className={styles.title}>
            Projects
          </h1>
          <p className={styles.subtitle}>
            Each project initializes Local, Staging, and protected Production environments with
            client-side HMAC verification.
          </p>
        </div>
        <div className={styles.countPill}>
          <span className="tabular">{projects.length}</span>{' '}
          {projects.length === 1 ? 'project' : 'projects'}
        </div>
      </div>

      <form className={styles.createForm} onSubmit={handleCreate}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="new-project-name">
            New project name
          </label>
          <input
            id="new-project-name"
            className={styles.input}
            type="text"
            placeholder="e.g. billing-service"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <button
          type="submit"
          className={styles.primaryBtn}
          disabled={createMutation.isPending}
        >
          <FolderPlus size={18} aria-hidden="true" />
          <span>{createMutation.isPending ? 'Creating...' : 'Create project'}</span>
        </button>
      </form>

      {formError ? (
        <div className={styles.errorBox} role="alert">
          {formError}
        </div>
      ) : null}

      {projectsQuery.isLoading ? (
        <div className={styles.stateBox} role="status">
          Loading your projects...
        </div>
      ) : projectsQuery.isError ? (
        <div className={styles.stateBox} role="alert">
          <p>
            {projectsQuery.error instanceof Error
              ? projectsQuery.error.message
              : 'Could not load projects.'}
          </p>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => projectsQuery.refetch()}
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : projects.length === 0 ? (
        <div className={styles.stateBox}>
          No projects yet. Create your first project above to generate a local project key.
        </div>
      ) : (
        <div className={styles.grid}>
          {projects.map((project) => (
            <article key={project.id} className={styles.projectCard}>
              <div>
                <h2 className={styles.projectName}>{project.name}</h2>
                <div className={styles.meta}>
                  <span className="mono">{project.slug}</span> · {project.environments.length}{' '}
                  environments
                </div>
              </div>
              <div>
                {project.status === 'ready' ? (
                  <StatusStamp status="PASS" text="Key initialized" />
                ) : (
                  <StatusStamp status="WARN" text="Key setup pending" />
                )}
              </div>
              <Link to={`/projects/${project.id}`} className={styles.cardLink}>
                <span>Open workbench</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
