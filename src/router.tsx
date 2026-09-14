import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '@/auth/AuthProvider';
import { canAny, type Permission } from '@/lib/rbac';
import { AppShell } from '@/components/layout/AppShell';
import Login from '@/pages/Login';
import Dashboard from '@/pages/Dashboard';
import Properties from '@/pages/Properties';
import PropertyDetail from '@/pages/PropertyDetail';
import Projects from '@/pages/Projects';
import Documents from '@/pages/Documents';
import TimelinePage from '@/pages/TimelinePage';
import Reports from '@/pages/Reports';
import AiCopilot from '@/pages/AiCopilot';
import SearchPage from '@/pages/SearchPage';
import Partners from '@/pages/Partners';
import NotificationsPage from '@/pages/NotificationsPage';
import Settings from '@/pages/Settings';
import Missions from '@/pages/partner/Missions';
import { useDataOrNull } from '@/api/DataProviderContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';

/** While on /login with an active session, bounce to the app (fixes post-login freeze). */
function RedirectIfAuthed({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  if (loading) return <SplashScreen />;
  if (session) return <Navigate to="/" replace />;
  return children;
}

function SplashScreen() {
  return (
    <div className="app-bg flex min-h-screen items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="relative">
          <div className="absolute inset-0 animate-ping rounded-full bg-gold/20" />
          <div className="relative h-14 w-14 animate-spin rounded-full border-2 border-gold/30 border-t-gold" />
        </div>
        <p className="text-sm font-medium tracking-wide text-muted-foreground">Auguy Copilot</p>
      </div>
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <SplashScreen />;
  if (!session) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}

function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { session } = useAuth();
  if (!session) return null;
  if (!canAny(session.user, [permission])) return <Navigate to="/" replace />;
  return children;
}

function PartnerShell() {
  return (
    <div className="app-bg min-h-screen">
      <main className="mx-auto w-full max-w-md px-4 py-6 safe-bottom">
        <Outlet />
      </main>
    </div>
  );
}

function DataGate({ children }: { children: ReactNode }) {
  const provider = useDataOrNull();
  if (!provider) return <SplashScreen />;
  return children;
}

export function AppRoutes() {
  const location = useLocation();

  // Scroll to top on navigation (production UX default)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname]);

  return (
    <Routes>
      <Route
        path="/login"
        element={
          <RedirectIfAuthed>
            <Login />
          </RedirectIfAuthed>
        }
      />

      {/* Partner field app (mobile-first, minimal) */}
      <Route
        path="/app"
        element={
          <RequireAuth>
            <DataGate>
              <PartnerRoute />
            </DataGate>
          </RequireAuth>
        }
      >
        <Route index element={<ErrorBoundary><Missions /></ErrorBoundary>} />
        <Route path="missions" element={<ErrorBoundary><Missions /></ErrorBoundary>} />
        <Route path="notifications" element={<ErrorBoundary><NotificationsPage /></ErrorBoundary>} />
      </Route>

      {/* Main web portal */}
      <Route
        element={
          <RequireAuth>
            <DataGate>
              <AppShell />
            </DataGate>
          </RequireAuth>
        }
      >
        <Route path="/" element={<ErrorBoundary><Dashboard /></ErrorBoundary>} />
        <Route path="/properties" element={<ErrorBoundary><Properties /></ErrorBoundary>} />
        <Route
          path="/properties/:id"
          element={
            <ErrorBoundary>
              <PropertyDetail />
            </ErrorBoundary>
          }
        />
        <Route
          path="/projects"
          element={
            <RequirePermission permission="project.view">
              <ErrorBoundary>
                <Projects />
              </ErrorBoundary>
            </RequirePermission>
          }
        />
        <Route
          path="/documents"
          element={
            <RequirePermission permission="document.view">
              <ErrorBoundary>
                <Documents />
              </ErrorBoundary>
            </RequirePermission>
          }
        />
        <Route path="/timeline" element={<ErrorBoundary><TimelinePage /></ErrorBoundary>} />
        <Route
          path="/reports"
          element={
            <RequirePermission permission="report.view">
              <ErrorBoundary>
                <Reports />
              </ErrorBoundary>
            </RequirePermission>
          }
        />
        <Route
          path="/ai"
          element={
            <RequirePermission permission="ai.chat">
              <ErrorBoundary>
                <AiCopilot />
              </ErrorBoundary>
            </RequirePermission>
          }
        />
        <Route path="/search" element={<ErrorBoundary><SearchPage /></ErrorBoundary>} />
        <Route
          path="/partners"
          element={
            <RequirePermission permission="partner.view">
              <ErrorBoundary>
                <Partners />
              </ErrorBoundary>
            </RequirePermission>
          }
        />
        <Route path="/notifications" element={<ErrorBoundary><NotificationsPage /></ErrorBoundary>} />
        <Route path="/settings" element={<ErrorBoundary><Settings /></ErrorBoundary>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

/** Partners are redirected to the field app; they never see the general portal. */
function PartnerRoute() {
  const { session } = useAuth();
  const location = useLocation();
  if (session?.user.role !== 'partner') {
    return <Navigate to="/" replace state={{ from: location }} />;
  }
  return <Outlet />;
}
