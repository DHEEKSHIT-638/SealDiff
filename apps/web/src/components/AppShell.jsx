import { Link } from 'react-router';
import { LogOut, ShieldCheck, WifiOff } from 'lucide-react';
import styles from './AppShell.module.css';

export function AppShell({ user, isOffline, onLogout, children }) {
  return (
    <div className={styles.appFrame}>
      <div className={styles.envelopeBand} aria-hidden="true" />
      <header className={styles.topBar}>
        <div className={styles.topBarInner}>
          <Link to={user ? '/projects' : '/auth'} className={styles.brand}>
            <ShieldCheck className={styles.brandIcon} size={22} aria-hidden="true" />
            <span>Sealdiff</span>
            <span className={styles.tag}>Local-only secrets</span>
          </Link>

          {user ? (
            <nav className={styles.navRight} aria-label="Account navigation">
              <Link to="/projects" className={styles.navBtn}>
                Projects
              </Link>
              <span className={styles.userEmail}>{user.email}</span>
              <button type="button" className={styles.navBtn} onClick={onLogout}>
                <LogOut size={16} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </nav>
          ) : null}
        </div>
      </header>

      {isOffline ? (
        <div className={styles.offlineBanner} role="alert">
          <WifiOff size={16} aria-hidden="true" />
          <span>Browser appears offline or the server is unreachable. Uploads are paused.</span>
        </div>
      ) : null}

      <main className={styles.main}>{children}</main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>Raw .env values and sdl1_ keys stay in browser tab memory</span>
          <span>Same-origin · Zero third-party scripts</span>
        </div>
      </footer>
    </div>
  );
}
