// src/components/EnvironmentsPage.jsx
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Layers, Plus } from "lucide-react";

import EnvironmentCard from "./EnvironmentCard";
import EnvironmentStatStrip from "./EnvironmentStatStrip";
import ProviderIcon from "./icons/ProviderIcon";
import { useAuraGreeting } from "./AuraChatButton";
import ConfirmDeleteModal from "./modals/ConfirmDeleteModal";
import GuideSetupPanel from "./onboarding/GuideSetupPanel";
import { useCatalog } from "../contexts/CatalogContext";
import { useOnboarding } from "../contexts/OnboardingContext";
import { useToast } from "../contexts/ToastContext";
import {
  SORTS,
  byProvider,
  filterAndSortEnvironments,
  providerFilters,
  statusFilters,
} from "../utils/environmentStats";
import { FilterTabs, ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { PageShell } from "@/components/shared/page-shell";
import { ResourceCardGrid } from "@/components/shared/resource-card";
import { ListPageSkeleton } from "@/components/shared/skeletons";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { describeError } from "@/lib/describe-error";

const SORT_KEY = "openprime-environments-sort";
const SORT_LABELS = {
  modified: "Recently modified",
  name: "Name A to Z",
  services: "Most services",
};

// The sort survives reloads (per browser); storage may be blocked.
const readSort = () => {
  try {
    const saved = localStorage.getItem(SORT_KEY);
    return SORTS.includes(saved) ? saved : "modified";
  } catch {
    return "modified";
  }
};

const NewEnvironmentButton = ({ size, variant }) => (
  <Button size={size} variant={variant} asChild>
    <Link to="/environments/create">
      <Plus aria-hidden />
      New environment
    </Link>
  </Button>
);

const ListHeader = ({ actions }) => (
  <PageHeader
    title="Environments"
    description="Manage and deploy your cloud infrastructure environments."
    actions={actions}
  />
);

// The list while the environments or the service catalog (service names)
// load: the static header at once (New environment works before the data),
// then the skeleton. Its PageShell and header stay mounted (no replayed
// entrance, focus kept) when the data arrives.
const loadingList = (
  <PageShell>
    <ListHeader actions={<NewEnvironmentButton />} />
    <ListPageSkeleton />
  </PageShell>
);

const EnvironmentsPage = ({
  environments,
  loading = false,
  loadError,
  onRetry,
  onRefresh,
  onDelete,
}) => {
  const toast = useToast();
  const catalog = useCatalog();
  const guide = useOnboarding();
  const hasEnvironments = environments.length > 0;
  // First run while the setup guide runs: its setup panel under the empty
  // state. The guide reads its steps (preferences, credentials) a moment
  // after the list: the skeleton stays until it is ready, so the empty state
  // never shows without the panel first. Without a guide (no provider)
  // nothing waits.
  const firstRun = !loading && !loadError && !hasEnvironments;
  const guideWaits = Boolean(firstRun && guide && !guide.ready);
  const setup = firstRun && Boolean(guide?.active);
  const busy = loading || catalog.status === "loading" || guideWaits;
  // Aura greets once the list shows its data, never over the skeleton, and
  // not over the setup panel: one voice on a new user's first screen.
  useAuraGreeting(!busy && !setup);
  const [query, setQuery] = useState("");
  // The provider and status filters are shareable and survive Back: they
  // live in ?provider= and ?status=.
  const [params, setParams] = useSearchParams();
  const provider = params.get("provider") ?? "all";
  const status = params.get("status") ?? "all";
  const [sort, setSort] = useState(readSort);
  const [deleting, setDeleting] = useState(null);

  const setFilter = (key) => (value) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === "all") next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );
  const setProvider = setFilter("provider");
  const setStatus = setFilter("status");

  // Environments on several clouds get a provider filter over the whole page:
  // the stat strip, the status tabs and the list show the chosen provider's.
  const providers = providerFilters(environments);
  const activeProvider = providers.some((o) => o.value === provider)
    ? provider
    : "all";
  const scoped = byProvider(environments, activeProvider);

  // A provider or status no environment has (an old link, the last one
  // deleted) is All, in the URL too.
  const loaded = !loading && !loadError;
  const staleProvider = loaded && provider !== activeProvider;
  const staleStatus =
    loaded &&
    status !== "all" &&
    !statusFilters(scoped).some((o) => o.value === status);
  useEffect(() => {
    if (staleProvider) setProvider("all");
  }, [staleProvider]);
  useEffect(() => {
    if (staleStatus) setStatus("all");
  }, [staleStatus]);

  // Opening the list reads the server again (jobs end after their page
  // closed, a push made on the detail page ticks the setup guide), except
  // during the first load, which already does. Once per visit: onRefresh is
  // a new function on every App render, so it is not a dependency.
  useEffect(() => {
    if (!loading) onRefresh?.();
  }, []);

  if (busy) return loadingList;

  const changeSort = (value) => {
    setSort(value);
    try {
      localStorage.setItem(SORT_KEY, value);
    } catch {
      // Not persisted; the choice still applies until reload.
    }
  };

  const options = [
    { value: "all", label: "All", count: scoped.length },
    ...statusFilters(scoped),
  ];
  const activeStatus = options.some((o) => o.value === status) ? status : "all";
  const visible = filterAndSortEnvironments(scoped, {
    query,
    status: activeStatus,
    sort,
  });
  const searchOnly = query.trim() !== "" && activeStatus === "all";

  const copyId = async (environment) => {
    try {
      await navigator.clipboard.writeText(environment.id);
      toast.success("Environment ID copied");
    } catch {
      toast.error("Couldn't copy to the clipboard.");
    }
  };

  // The dialog closes after this returns, also after a failure (toasted here).
  const confirmDelete = async () => {
    const environment = deleting;
    try {
      await onDelete(environment.id);
      toast.success(`Deleted ${environment.name}.`);
    } catch (error) {
      toast.error(describeError(error, `delete ${environment.name}`));
    }
  };

  return (
    <PageShell>
      <ListHeader
        // First run: the empty state carries New environment (and the
        // sidebar keeps its own).
        actions={hasEnvironments || loadError ? <NewEnvironmentButton /> : null}
      />
      {loadError ? (
        <ErrorState
          thing="environments"
          message={loadError.message}
          requestId={loadError.requestId}
          onRetry={onRetry}
        />
      ) : !hasEnvironments ? (
        // First run: the empty state carries New environment. While the
        // setup guide runs, its panel under it is where to start (the one
        // primary), so the empty state points there and New environment is
        // secondary.
        <>
          <EmptyState
            icon={Layers}
            title="No environments yet"
            description={
              setup
                ? "Create an environment to generate Terraform, Helm and Argo CD code for AWS. New here? Start with the steps below."
                : "Create an environment to generate Terraform, Helm and Argo CD code for AWS."
            }
            action={
              <NewEnvironmentButton
                size="sm"
                variant={setup ? "secondary" : undefined}
              />
            }
          />
          {setup ? <GuideSetupPanel /> : null}
        </>
      ) : (
        <>
          {providers.length > 1 ? (
            <FilterTabs
              label="Provider"
              value={activeProvider}
              onChange={setProvider}
              options={[
                { value: "all", label: "All", count: environments.length },
                ...providers.map((o) => ({
                  ...o,
                  label: (
                    <>
                      <ProviderIcon
                        provider={o.value}
                        className="h-3.5 w-auto max-w-5"
                      />
                      {o.label}
                    </>
                  ),
                })),
              ]}
            />
          ) : null}
          <EnvironmentStatStrip environments={scoped} />
          <ListToolbar
            search={query}
            onSearchChange={setQuery}
            searchLabel="Search environments"
            origins={options}
            origin={activeStatus}
            onOriginChange={setStatus}
            resultCount={visible.length}
            resultNoun={["environment", "environments"]}
            sort={
              <Select value={sort} onValueChange={changeSort}>
                <SelectTrigger
                  aria-label="Sort environments"
                  className="w-auto"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" align="end">
                  {SORTS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {SORT_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
          {visible.length === 0 ? (
            searchOnly ? (
              <EmptyState
                variant="filtered"
                title="No environments found"
                description={`No environments match "${query.trim()}".`}
                clearLabel="Clear search"
                onClearFilters={() => setQuery("")}
              />
            ) : (
              <EmptyState
                variant="filtered"
                title="No environments found"
                onClearFilters={() => {
                  setQuery("");
                  setStatus("all");
                }}
              />
            )
          ) : (
            <ResourceCardGrid>
              {visible.map((environment) => (
                <EnvironmentCard
                  key={environment.id}
                  environment={environment}
                  onCopyId={copyId}
                  onDelete={onDelete ? setDeleting : undefined}
                />
              ))}
            </ResourceCardGrid>
          )}
        </>
      )}
      {deleting ? (
        <ConfirmDeleteModal
          environment={deleting}
          onClose={() => setDeleting(null)}
          onConfirm={confirmDelete}
        />
      ) : null}
    </PageShell>
  );
};

export default EnvironmentsPage;
