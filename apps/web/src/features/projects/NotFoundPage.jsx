import { Link } from 'react-router';
import styles from './NotFoundPage.module.css';

export function NotFoundPage() {
  return (
    <section className={styles.card}>
      <h1 className={styles.title}>Page not found</h1>
      <p className={styles.text}>
        The page or project route you requested does not exist or is not accessible.
      </p>
      <Link to="/projects" className={styles.linkBtn}>
        Back to projects
      </Link>
    </section>
  );
}
