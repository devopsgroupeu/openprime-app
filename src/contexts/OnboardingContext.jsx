import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import authService from "../services/authService";
import { githubStatus, listInstallations } from "../services/githubService";

// State of the setup guide (OP-283) for the whole app, so the guide can follow
// the user from page to page. Each step is worked out from real data where the
// app can see it (a saved AWS key, a GitHub connection, environments, a
// successful push). What it cannot see (a deployment run on GitHub) and
// whether the guide is collapsed live in the user's preferences, so the guide
// reads the same on every device. The account steps (AWS, GitHub) are done
// once; the environment steps follow one environment (`focus`), so they start
// again for every new one.
//
// Pages that host a step report their progress here: the AWS connect dialog
// (setAwsProgress) and the wizard (setWizard), both null while closed.
//
// The guide is drawn in several places at once (the sidebar card, the top
// bar entry, the Get started page) around one GuideHost in the shell, which
// mounts the spotlight and the deploy guide once (the AWS connect dialog is
// Settings' own: step 1 leads there, see useGuideTour). What they share
// lives here too: the step that just ticked (justDone), whether the deploy
// guide is open and whether the spotlight found the current point's element.
//
// The highlight (Langdock's tour) is one code path for "Show me where" and a
// click on a step row: showWhere(from, path) starts it, GuideHost pins it to
// the step's current point once `path` (the page a row's click leads to) is
// on screen (shownPoint, a point's label) and moves it on with Next,
// endShowing(refocus) ends it and can give the focus back to `from`.

const OnboardingContext = createContext(null);

export const useOnboarding = () => useContext(OnboardingContext);

const pushedOk = (env) => env?.last_push_status === "succeeded";

const newestFirst = (list) =>
  [...list].sort((a, b) =>
    String(b.created_at || "").localeCompare(String(a.created_at || "")),
  );

export function OnboardingProvider({
  environments = [],
  refreshEnvironments,
  available = true,
  children,
}) {
  const [prefs, setPrefs] = useState(null);
  const [hasCredentials, setHasCredentials] = useState(null);
  const [awsProgress, setAwsProgress] = useState(null);
  // GitHub connected (an installation of the App): null until known.
  const [githubConnected, setGithubConnected] = useState(null);
  // Whether this OpenPrime has a GitHub App at all: null until known.
  const [githubApp, setGithubApp] = useState(null);
  // The environment the environment steps follow, picked on the Get started
  // page; null follows the newest one not through yet.
  const [focusId, setFocusId] = useState(null);
  const [wizard, setWizard] = useState(null);
  const [showing, setShowing] = useState(false);
  const [shownPoint, setShownPoint] = useState(null);
  // The page the highlight waits for. The router moves in a transition, after
  // the click's own update, so the page being left is still on screen at
  // first and may have a point of the step too.
  const [showOn, setShowOn] = useState(null);
  const [targetFound, setTargetFound] = useState(false);
  const [deployGuideOpen, setDeployGuideOpen] = useState(false);
  // The doneText of the step that just ticked, for a moment (GuideHost).
  const [justDone, setJustDone] = useState(null);
  // The AWS key connected in step 1, so step 5 can fill in the GitHub secrets
  // without asking for it again. Only in this page's memory: never stored, gone
  // on reload, and dropped when the guide is done. The server never hands a
  // stored key back (cloudCredentialController), so this is the only copy the
  // browser can have.
  const [connectedAwsKey, setConnectedAwsKey] = useState(null);
  const prefsRef = useRef({});
  // Where the focus goes back to when the highlight ends: the step row or the
  // "Show me where" link that started it.
  const returnTo = useRef(null);
  // Where the focus goes back to when the deploy guide opened from a step row
  // closes (returnDialogFocus): the row, or the top bar's entry when the row
  // went away with the mobile sheet.
  const dialogReturn = useRef(null);
  // App passes a new function on every render; keep the latest without making
  // every callback below change with it.
  const refreshEnvironmentsRef = useRef(refreshEnvironments);
  refreshEnvironmentsRef.current = refreshEnvironments;

  const loadCredentials = useCallback(
    () =>
      authService
        .get("/cloud-credentials")
        .then((res) => setHasCredentials((res.credentials || []).length > 0))
        // A failed check keeps what we knew; unknown counts as not connected.
        .catch(() => setHasCredentials((known) => known ?? false)),
    [],
  );

  const loadGithub = useCallback(
    () =>
      githubStatus()
        .then((enabled) => {
          setGithubApp(enabled);
          return enabled
            ? listInstallations().then((list) => list.length > 0)
            : false;
        })
        .then(setGithubConnected)
        .catch(() => setGithubConnected((known) => known ?? false)),
    [],
  );

  useEffect(() => {
    let active = true;
    loadGithub();
    authService
      .get("/users/me/preferences")
      .then((res) => {
        if (!active) return;
        prefsRef.current = res.preferences?.onboarding || {};
        setPrefs(prefsRef.current);
      })
      .catch(() => active && setPrefs({}));
    loadCredentials();
    return () => {
      active = false;
    };
  }, [loadCredentials, loadGithub]);

  const refresh = useCallback(() => {
    loadCredentials();
    loadGithub();
    refreshEnvironmentsRef.current?.();
  }, [loadCredentials, loadGithub]);

  // A new environment: the environment steps follow it, not the one picked
  // before it was created.
  const environmentCount = environments.length;
  const seenCount = useRef(environmentCount);
  useEffect(() => {
    if (environmentCount > seenCount.current) setFocusId(null);
    seenCount.current = environmentCount;
  }, [environmentCount]);

  // Something may have changed in another tab (a key saved, a push started
  // there): look again when the user comes back to this one.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  // Preferences merge one level deep on the server, so the whole object goes.
  const savePrefs = useCallback((patch) => {
    const next = { ...prefsRef.current, ...patch };
    prefsRef.current = next;
    setPrefs(next);
    authService
      .put("/users/me/preferences", { onboarding: next })
      .catch((error) =>
        console.error("Failed to save the setup guide:", error),
      );
  }, []);

  // Deployed is the user's word (the deploy guide's Done or Mark as done),
  // kept per environment. Before that it was one flag for the account, set
  // for the first environment: it still counts for the oldest pushed one.
  const deployedIds = useMemo(() => {
    const ids = new Set((prefs?.deployedEnvironments || []).map(String));
    if (prefs?.deployed) {
      const first = newestFirst(environments.filter(pushedOk)).at(-1);
      if (first) ids.add(String(first.id));
    }
    return ids;
  }, [prefs, environments]);
  const deployedOk = useCallback(
    (env) => Boolean(env) && deployedIds.has(String(env.id)),
    [deployedIds],
  );
  const through = useCallback(
    (env) => pushedOk(env) && deployedOk(env),
    [deployedOk],
  );

  // The environment the environment steps follow: the one picked, else the
  // newest not through yet, else the newest. None before the first one.
  const ordered = useMemo(() => newestFirst(environments), [environments]);
  const focus =
    ordered.find((env) => String(env.id) === String(focusId)) ||
    ordered.find((env) => !through(env)) ||
    ordered[0] ||
    null;

  // Repositories over SSH with a deploy key instead of the GitHub App: on an
  // OpenPrime without an App (self-hosted installs), or chosen in step 2 for
  // GitLab or another Git host. Then there is nothing to connect, and the
  // wizard asks for the repository's SSH address and a deploy key.
  const sshRepository = githubApp === false || Boolean(prefs?.sshRepository);

  const steps = useMemo(
    () => [
      { id: "aws", done: Boolean(hasCredentials) },
      { id: "github", done: Boolean(githubConnected) || sshRepository },
      { id: "environment", done: Boolean(focus) },
      { id: "push", done: pushedOk(focus) },
      { id: "deploy", done: deployedOk(focus) },
    ],
    [hasCredentials, githubConnected, sshRepository, focus, deployedOk],
  );

  const ready =
    available &&
    prefs !== null &&
    hasCredentials !== null &&
    githubConnected !== null;
  const current = steps.find((step) => !step.done)?.id ?? null;
  const doneCount = steps.filter((step) => step.done).length;

  // The push step and the deploy guide lead to the environment followed.
  const pushTarget = focus;

  const showWhere = useCallback((from = null, path = null) => {
    returnTo.current = from;
    setShownPoint(null);
    setShowOn(path);
    setShowing(true);
  }, []);

  // `refocus` for Escape, Close and Got it; a click elsewhere keeps the focus
  // where the user put it, and so does the page or the step changing. A row
  // that went away (the mobile sheet closed, the page it was on) leaves it
  // to `fallback` (GuideHost passes the ringed element) or the main landmark.
  const endShowing = useCallback((refocus = false, fallback = null) => {
    const from = returnTo.current;
    returnTo.current = null;
    setShowing(false);
    setShownPoint(null);
    setShowOn(null);
    if (!refocus) return;
    if (from?.isConnected) from.focus();
    else if (fallback?.isConnected) fallback.focus();
    else document.getElementById("main")?.focus();
  }, []);

  // "Show me where" was asked for one step; the next step starts quiet again.
  useEffect(() => endShowing(), [current, endShowing]);

  const value = useMemo(
    () => ({
      ready,
      active: ready && current !== null,
      steps,
      current,
      doneCount,
      environments,
      pushTarget,
      collapsed: Boolean(prefs?.collapsed),
      setCollapsed: (collapsed) => savePrefs({ collapsed }),
      githubApp,
      sshRepository,
      chooseSshRepository: (on) => savePrefs({ sshRepository: on }),
      focus,
      // `ordered` newest first, with `through` (pushed and deployed) for the
      // Get started page's picker.
      ordered,
      through,
      setFocusId,
      markDeployed: () => {
        if (!focus) return;
        setConnectedAwsKey(null);
        const ids = new Set(prefsRef.current.deployedEnvironments || []);
        ids.add(String(focus.id));
        savePrefs({ deployedEnvironments: [...ids] });
      },
      connectedAwsKey,
      rememberAwsKey: (credentials) =>
        setConnectedAwsKey(
          credentials?.accessKey && credentials?.secretKey
            ? {
                accessKey: credentials.accessKey,
                secretKey: credentials.secretKey,
              }
            : null,
        ),
      awsProgress,
      setAwsProgress,
      wizard,
      setWizard,
      showing,
      showOn,
      shownPoint,
      setShownPoint,
      showWhere,
      endShowing,
      targetFound,
      setTargetFound,
      deployGuideOpen,
      openDeployGuide: (from = null) => {
        dialogReturn.current = from;
        setDeployGuideOpen(true);
      },
      closeDeployGuide: () => setDeployGuideOpen(false),
      // The deploy guide's onCloseAutoFocus; without a `from` the dialog's
      // own focus return applies.
      returnDialogFocus: (event) => {
        const from = dialogReturn.current;
        dialogReturn.current = null;
        if (!from?.isConnected) return;
        event.preventDefault();
        from.focus();
      },
      justDone,
      setJustDone,
      refresh,
    }),
    [
      ready,
      current,
      steps,
      doneCount,
      environments,
      pushTarget,
      focus,
      ordered,
      through,
      prefs,
      savePrefs,
      githubApp,
      sshRepository,
      awsProgress,
      wizard,
      showing,
      showOn,
      shownPoint,
      showWhere,
      endShowing,
      targetFound,
      deployGuideOpen,
      justDone,
      connectedAwsKey,
      refresh,
    ],
  );

  return (
    <OnboardingContext.Provider value={value}>
      {children}
    </OnboardingContext.Provider>
  );
}
