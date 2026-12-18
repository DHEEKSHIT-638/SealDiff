import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { authApi, setUnauthorizedHandler } from '../lib/apiClient.js';
import { clearAllProjectKeys } from '../lib/keyStore.js';
import { AppShell } from '../components/AppShell.jsx';
import { AuthPage } from '../features/auth/AuthPage.jsx';
import { ProjectsPage } from '../features/projects/ProjectsPage.jsx';
import { WorkbenchPage } from '../features/projects/WorkbenchPage.jsx';
import { NotFoundPage } from '../features/projects/NotFoundPage.jsx';
import styles from './App.module.css';

export function AppRoutes({ initialUser = undefined }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(initialUser);
  const [checkingSession, setCheckingSession] = useState(initialUser === undefined);
  const [sessionNotice, setSessionNotice] = useState('');
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    function handleOnline() {
      setIsOffline(false);
    }
    function handleOffline() {
      setIsOffline(true);
    }
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAllProjectKeys();
      queryClient.clear();
      setUser(null);
      setSessionNotice('Your session expired. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, [queryClient]);

  useEffect(() => {
    if (initialUser !== undefined) return;
    let active = true;
    authApi
      .me()
      .then((data) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [initialUser]);

  async function handleLogout() {
    clearAllProjectKeys();
    queryClient.clear();
    try {
      await authApi.logout();
    } catch {
      // Clear local session state even if network call fails
    }
    setUser(null);
    setSessionNotice('');
  }

  return (
    <AppShell user={user} isOffline={isOffline} onLogout={handleLogout}>
      {checkingSession ? (
        <div className={styles.sessionLoading} role="status">
          Checking active session...
        </div>
      ) : (
        <Routes>
          <Route
            path="/auth"
            element={
              user ? (
                <Navigate to="/projects" replace />
              ) : (
                <AuthPage
                  sessionNotice={sessionNotice}
                  onAuthenticated={(nextUser) => {
                    setSessionNotice('');
                    setUser(nextUser);
                  }}
                />
              )
            }
          />
          <Route
            path="/projects"
            element={user ? <ProjectsPage /> : <Navigate to="/auth" replace />}
          />
          <Route
            path="/projects/:projectId"
            element={user ? <WorkbenchPage /> : <Navigate to="/auth" replace />}
          />
          <Route
            path="/"
            element={<Navigate to={user ? '/projects' : '/auth'} replace />}
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      )}
    </AppShell>
  );
}

export function App({ initialUser } = {}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            refetchOnWindowFocus: false
          }
        }
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes initialUser={initialUser} />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
