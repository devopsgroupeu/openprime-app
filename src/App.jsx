// src/App.js
import { useState, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router";
import EnvironmentsPage from "./components/EnvironmentsPage";
import EnvironmentDetailPage from "./components/EnvironmentDetailPage";
import GetStartedPage from "./components/GetStartedPage";
import SettingsPage from "./components/SettingsPage";
import WizardPage from "./components/WizardPage";
import AppLayout from "./components/layout/AppLayout";
import ErrorBoundary from "./components/ErrorBoundary";
import authService from "./services/authService";
import { useAuth } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { ToastProvider } from "./contexts/ToastContext";
import { AuthProvider } from "./contexts/AuthContext";
import { OnboardingProvider } from "./contexts/OnboardingContext";
import GithubCallbackPage from "./components/github/GithubCallbackPage";
import { PageShell } from "@/components/shared/page-shell";
import { FullScreenState, NotFound } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { serverMessage } from "@/lib/describe-error";

function AppContent() {
  // AuthProvider renders its own loading screen, so auth has settled here.
  const { isAuthenticated, authError, retryAuth } = useAuth();
  const [environments, setEnvironments] = useState([]);
  // True until the first load ends, so the list never flashes its empty state.
  const [environmentsLoading, setEnvironmentsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    if (isAuthenticated) {
      loadEnvironments();
    }
  }, [isAuthenticated]);

  const loadEnvironments = async () => {
    try {
      setEnvironmentsLoading(true);
      setLoadError(null);
      const userEnvironments = await authService.get("/environments");
      setEnvironments(userEnvironments);
    } catch (error) {
      console.error("Failed to load environments:", error);
      setLoadError({
        message: serverMessage(error),
        requestId: error.requestId,
      });
      setEnvironments([]);
    } finally {
      setEnvironmentsLoading(false);
    }
  };

  // A quiet reload, without the list's loading state: when the list opens
  // again (a job may have ended after its page closed) and from the setup
  // guide (a push made on the detail page ticks its push step, a tab the
  // user comes back to). As on main, a failure keeps what is on screen: only
  // the first load and Retry set the list's error (and with it hide the
  // guide), so a blip on a tab switch closes no dialog. A reload that works
  // clears an error left by the first load.
  const refreshEnvironments = async () => {
    try {
      setEnvironments(await authService.get("/environments"));
      setLoadError(null);
    } catch (error) {
      console.error("Failed to reload environments:", error);
    }
  };

  const handleCreateEnvironment = async (newEnv) => {
    try {
      const createdEnvironment = await authService.post(
        "/environments",
        newEnv,
      );
      setEnvironments([createdEnvironment, ...environments]);
      return createdEnvironment;
    } catch (error) {
      console.error("Failed to create environment:", error);
      throw error;
    }
  };

  const handleDeleteEnvironment = async (envId) => {
    try {
      await authService.delete(`/environments/${envId}`);
      setEnvironments(environments.filter((env) => env.id !== envId));
    } catch (error) {
      console.error("Failed to delete environment:", error);
      throw error;
    }
  };

  const handleUpdateEnvironment = async (updatedEnv) => {
    try {
      const updated = await authService.put(
        `/environments/${updatedEnv.id}`,
        updatedEnv,
      );
      setEnvironments(
        environments.map((env) => (env.id === updated.id ? updated : env)),
      );
      return updated;
    } catch (error) {
      console.error("Failed to update environment:", error);
      throw error;
    }
  };

  // The detail page's copy of an environment (after a job, a key rotation)
  // replaces the list's.
  const handleEnvironmentChange = (changed) =>
    setEnvironments((list) =>
      list.map((env) => (env.id === changed.id ? changed : env)),
    );

  // The layout rule: every signed-in screen is a page of AppLayout (sidebar,
  // top bar, content area), the wizard, the catalog wait, not found and a
  // page crash included. Only the screens before sign-in, where there is no
  // user to show a sidebar for, are full screen: these two and AuthProvider's
  // "Signing you in...".
  //
  // An unreachable Keycloak is not an expired session. Saying so, with a way
  // out, beats a spinner that will never resolve.
  if (authError) {
    return (
      <FullScreenState
        logo
        title="Couldn't reach the sign-in service"
        description="Your account and environments are unaffected. This is a connection problem, not a sign-out."
        primary={
          <Button size="lg" onClick={retryAuth}>
            Try again
          </Button>
        }
      />
    );
  }

  if (!isAuthenticated) {
    return <FullScreenState logo loading title="Redirecting to sign in..." />;
  }

  return (
    <ToastProvider>
      <BrowserRouter>
        {/* The setup guide follows the user across every page, the wizard
            included, so its state sits above the routes; the shell renders
            its panel. While the environment list loads or fails to load it
            would read every step as undone, so it waits for the list. */}
        <OnboardingProvider
          environments={environments}
          refreshEnvironments={refreshEnvironments}
          available={!environmentsLoading && !loadError}
        >
          <Routes>
            <Route element={<AppLayout environments={environments} />}>
              <Route
                path="/"
                element={<Navigate to="/environments" replace />}
              />
              <Route
                path="/environments"
                element={
                  <EnvironmentsPage
                    environments={environments}
                    loading={environmentsLoading}
                    loadError={loadError}
                    onRetry={loadEnvironments}
                    onRefresh={refreshEnvironments}
                    onDelete={handleDeleteEnvironment}
                  />
                }
              />
              {/* The URL people guess for the wizard; before :id. */}
              <Route
                path="/environments/new"
                element={<Navigate to="/environments/create" replace />}
              />
              <Route
                path="/environments/create"
                element={
                  <WizardPage
                    onCreateEnvironment={handleCreateEnvironment}
                    onUpdateEnvironment={handleUpdateEnvironment}
                  />
                }
              />
              <Route
                path="/environments/:id"
                element={
                  <EnvironmentDetailPage
                    onDelete={handleDeleteEnvironment}
                    onEnvironmentChange={handleEnvironmentChange}
                  />
                }
              />
              <Route
                path="/environments/:id/edit"
                element={
                  <WizardPage
                    onCreateEnvironment={handleCreateEnvironment}
                    onUpdateEnvironment={handleUpdateEnvironment}
                  />
                }
              />
              <Route
                path="/settings"
                element={<Navigate to="/settings/account" replace />}
              />
              <Route path="/settings/:tab" element={<SettingsPage />} />
              {/* GitHub comes back here after connecting the App. */}
              <Route path="/github/callback" element={<GithubCallbackPage />} />
              {/* The setup guide as a page (the sidebar card's "View all
                  steps"). It waits for the environment list, so it shows
                  the list's failure too. */}
              <Route
                path="/get-started"
                element={
                  <GetStartedPage
                    loadError={loadError}
                    onRetry={loadEnvironments}
                  />
                }
              />
              <Route
                path="*"
                element={
                  <PageShell width="detail">
                    <NotFound title="Page not found" />
                  </PageShell>
                }
              />
            </Route>
          </Routes>
        </OnboardingProvider>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      {/* Above the auth gate, so the sign-in screens get the theme too. */}
      <ThemeProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
