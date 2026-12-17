import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { ChevronRight, Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageShell } from "@/components/shared/page-shell";
import { ErrorState } from "@/components/shared/states";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useOnboarding } from "../contexts/OnboardingContext";
import GuideStepBody from "./onboarding/GuideStepBody";
import { ProgressRing } from "./onboarding/ProgressRing";
import { StepIcon } from "./onboarding/StepIcon";
import {
  ACCOUNT_STEPS,
  ENVIRONMENT_STEPS,
  STEPS,
  STEP_ORDER,
  lockedHint,
  stepStatus,
} from "./onboarding/guideSteps";
import { GET_STARTED, WIZARD_CREATE } from "./onboarding/useGuidePoints";

const TOTAL = STEP_ORDER.length;

// The hero's half circle, left to right over the top: a 12 px stroke with
// round ends, inside a 160 x 88 box.
const ARC = "M 10 80 A 70 70 0 0 1 150 80";

// The row group of DESIGN 3.6: the card that holds the steps.
const CARD = "overflow-hidden rounded-xl bg-card ring-1 ring-border ring-inset";

/** The gauge: track `stroke-border`, the done steps `stroke-primary`. */
function Gauge({ done }) {
  return (
    <svg
      viewBox="0 0 160 88"
      aria-hidden="true"
      className="absolute inset-0 size-full"
    >
      <path
        d={ARC}
        fill="none"
        strokeWidth={12}
        strokeLinecap="round"
        className="stroke-border"
      />
      {done > 0 ? (
        <path
          d={ARC}
          fill="none"
          strokeWidth={12}
          strokeLinecap="round"
          pathLength={TOTAL}
          strokeDasharray={`${done} ${TOTAL}`}
          className="stroke-primary"
        />
      ) : null}
    </svg>
  );
}

/**
 * The calm top of the page (Langdock's, without points and avatar): the
 * gauge with "N / 5" in its bowl and "steps done" under it, one sentence.
 * While the guide loads, a bar stands in for the number and the hero is
 * hidden from screen readers: the steps' busy region speaks for the page.
 */
function Hero({ done }) {
  const loading = done === null;
  // A bar is a div, which a paragraph cannot hold.
  const Text = loading ? "div" : "p";
  const Box = loading ? "div" : "span";
  return (
    <Text
      aria-hidden={loading || undefined}
      className="flex flex-col items-center gap-1 self-center"
    >
      <Box className="relative flex h-22 w-40 items-end justify-center">
        <Gauge done={loading ? 0 : done} />
        {loading ? (
          <Skeleton className="my-0.5 h-6.5 w-18" />
        ) : (
          <span className="relative text-3xl leading-none font-semibold tabular-nums">
            {done}
            <span className="text-muted-foreground"> / {TOTAL}</span>
          </span>
        )}
      </Box>{" "}
      <span className="text-sm text-muted-foreground">steps done</span>
    </Text>
  );
}

/**
 * One step: a full-row trigger (marker, title, chevron) over GuideStepBody,
 * indented under the title. `status` is stepStatus's: done (checked, title
 * struck through), current (`aria-current`, title medium) or locked (a lock,
 * title muted, and `hint`, "Do step N first", as the trigger's description,
 * since the lock is not named). An action in the body that takes the user
 * elsewhere (a tour, a dialog, the repository address saved) first puts the
 * focus on the row and starts from it, so the highlight or a dialog gives it
 * back there and a step that ticks does not drop it. `landing` changes when
 * another page sends the user to this step (a done or locked step's click):
 * the row scrolls to the top and takes the focus, so it does not open below
 * the fold.
 */
function StepRow({ step, status, hint, open, onOpenChange, landing }) {
  const trigger = useRef(null);
  const id = useId();
  const current = status === "current";
  const locked = status === "locked";

  useEffect(() => {
    const row = trigger.current;
    if (!landing || !row) return undefined;
    row.scrollIntoView({
      block: "start",
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
    // The popover or the mobile sheet the click came from gives the focus
    // back to its opener as it goes: take it after that, half a second at
    // most.
    const until = Date.now() + 500;
    let timer;
    const focus = () => {
      const closing = document.querySelector(
        '[role="dialog"][data-state="closed"]',
      );
      if (closing && Date.now() < until) timer = setTimeout(focus, 50);
      else row.focus({ preventScroll: true });
    };
    focus();
    return () => clearTimeout(timer);
  }, [landing]);

  return (
    <li>
      <Collapsible
        open={open}
        onOpenChange={onOpenChange}
        className="transition-[background-color] duration-(--dur-fast) data-[state=open]:bg-muted/30"
      >
        <h3>
          <CollapsibleTrigger
            ref={trigger}
            aria-current={current ? "step" : undefined}
            aria-describedby={locked ? `${id}-hint` : undefined}
            className="group flex w-full items-center gap-3 px-3.5 py-3 text-left text-sm outline-none transition-[background-color] duration-(--dur-fast) hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset max-md:min-h-11"
          >
            {/* The space keeps "Done" and the title two words in the
                row's name; the flex row does not render it. */}
            <StepIcon state={status} size="md" />{" "}
            <span
              className={cn(
                "min-w-0 flex-1",
                current && "font-medium",
                status === "done" && "text-muted-foreground line-through",
                locked && "text-muted-foreground",
              )}
            >
              {STEPS[step].title}
            </span>
            <ChevronRight
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--dur-fast) group-data-[state=open]:rotate-90"
            />
          </CollapsibleTrigger>
        </h3>
        {locked ? (
          <span id={`${id}-hint`} hidden>
            {hint}
          </span>
        ) : null}
        <CollapsibleContent className="pr-3.5 pb-3.5 pl-11.5">
          <GuideStepBody
            step={step}
            onAction={() => {
              trigger.current?.focus();
              return trigger.current;
            }}
          />
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/**
 * A part of the guide in one card (Langdock's section): its title, "N / M",
 * "N% done" with a small ring, then a row per step. `header` goes next to
 * the title (the environment picker), `footer` under the rows. The current
 * step is open on load; when the guide moves on (a step ticks here), the new
 * current step opens too, and so does a step another page sent the user to
 * (a click on a done or locked step in the sidebar card: the navigation's
 * `state.step`). Other rows open and close on their own. The step sent to is
 * also brought into view with the focus on its row.
 */
function StepsCard({ guide, title, stepIds, header = null, footer = null }) {
  const id = useId();
  const location = useLocation();
  const current = stepIds.includes(guide.current) ? guide.current : null;
  const doneCount = guide.steps.filter(
    (step) => stepIds.includes(step.id) && step.done,
  ).length;
  const total = stepIds.length;
  const percent = Math.round((doneCount / total) * 100);
  const asked = stepIds.includes(location.state?.step)
    ? location.state.step
    : null;
  const [open, setOpen] = useState(() =>
    [...new Set([current, asked])].filter(Boolean),
  );
  const [shown, setShown] = useState(current);
  const [visit, setVisit] = useState(location.key);
  const landOn = () =>
    asked && !(guide.showing && guide.showOn === GET_STARTED)
      ? { step: asked, key: location.key }
      : null;
  const [landing, setLanding] = useState(landOn);
  let opened = open;
  if (current !== shown) {
    setShown(current);
    if (current && !opened.includes(current)) opened = [...opened, current];
  }
  if (location.key !== visit) {
    setVisit(location.key);
    setLanding(landOn());
    if (asked && !opened.includes(asked)) opened = [...opened, asked];
  }
  if (opened !== open) setOpen(opened);

  const toggle = (step) => (next) =>
    setOpen((list) =>
      next ? [...list, step] : list.filter((item) => item !== step),
    );

  return (
    <section aria-labelledby={`${id}-title`} className={CARD}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b px-3.5 py-3">
        <h2 id={`${id}-title`} className="text-md font-semibold">
          {title}
        </h2>
        <span className="text-sm text-muted-foreground tabular-nums">
          {doneCount} / {total}
        </span>
        {header}
        <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
          {percent}% done
          <ProgressRing
            done={doneCount}
            total={total}
            size={16}
            count={false}
          />
        </span>
      </div>
      <ol className="divide-y divide-border">
        {stepIds.map((step) => (
          <StepRow
            key={step}
            step={step}
            status={stepStatus(guide.steps, step)}
            hint={lockedHint(guide.steps)}
            open={open.includes(step)}
            onOpenChange={toggle(step)}
            landing={landing?.step === step ? landing.key : null}
          />
        ))}
      </ol>
      {footer}
    </section>
  );
}

/**
 * Which environment the environment steps follow, when there is more than
 * one: newest first, the ones through (pushed and deployed) marked.
 */
function EnvironmentPicker({ guide }) {
  const id = useId();
  if (guide.ordered.length < 2) return null;
  return (
    <span className="flex items-center gap-2">
      <label htmlFor={id} className="sr-only">
        Environment
      </label>
      <NativeSelect
        id={id}
        size="sm"
        value={String(guide.focus?.id ?? "")}
        onChange={(event) => guide.setFocusId(event.target.value)}
      >
        {guide.ordered.map((env) => (
          <NativeSelectOption key={env.id} value={String(env.id)}>
            {env.name}
            {guide.through(env) ? " (set up)" : ""}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </span>
  );
}

/**
 * The environment part: one environment at a time, from its form to its
 * deployment. Once the one followed is through, the next one starts here.
 */
function EnvironmentCard({ guide }) {
  const through = guide.focus && guide.through(guide.focus);
  return (
    <StepsCard
      guide={guide}
      title={guide.focus ? "Your environment" : "Your first environment"}
      stepIds={ENVIRONMENT_STEPS}
      header={<EnvironmentPicker guide={guide} />}
      footer={
        through ? (
          <div className="flex flex-wrap items-center gap-3 border-t px-3.5 py-3 text-sm">
            <p className="min-w-0 flex-1 text-muted-foreground">
              {guide.focus.name} is set up. The next environment starts here
              too.
            </p>
            <Button asChild>
              <Link to={WIZARD_CREATE}>
                <Plus aria-hidden />
                Create another environment
              </Link>
            </Button>
          </div>
        ) : null
      }
    />
  );
}

const TITLE_BARS = ["w-40", "w-58", "w-40", "w-52", "w-32"];

/** The card while the guide waits for its data: the page's one busy region. */
function StepsCardSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading your setup steps"
      className={CARD}
    >
      <div className="flex items-center gap-2 border-b px-3.5 py-3">
        <Skeleton className="my-0.5 h-4 w-28" />
        <Skeleton className="my-0.5 h-3.5 w-8" />
        <Skeleton className="my-0.5 ml-auto h-3 w-20" />
      </div>
      <div className="divide-y divide-border">
        {TITLE_BARS.map((width, i) => (
          <div
            key={i}
            className="flex items-center gap-3 px-3.5 py-3 max-md:min-h-11"
          >
            <Skeleton className="size-5 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <Skeleton className={cn("my-0.5 h-3.5 max-w-full", width)} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * The setup guide as a page (`/get-started`, the sidebar card's "View all
 * steps"): the progress, then the five steps as expandable rows, each with
 * its body (GuideStepBody). The dialogs the steps open and the highlight live
 * once in the shell (GuideHost). When the guide is done, the steps stay
 * listed, all done. The guide waits for the environment list: while it
 * loads, a skeleton; when it failed, the list's error with Try again.
 */
export default function GetStartedPage({ loadError = null, onRetry }) {
  const guide = useOnboarding();
  const ready = Boolean(guide?.ready);

  return (
    <PageShell width="detail">
      {loadError ? null : <Hero done={ready ? guide.doneCount : null} />}
      <PageHeader
        title="Get started with OpenPrime"
        documentTitle="Get started"
        description="Connect your accounts once, then take each environment from its form to its deployment."
      />
      {loadError ? (
        <ErrorState
          thing="environments"
          message={loadError.message}
          requestId={loadError.requestId}
          onRetry={onRetry}
        />
      ) : ready ? (
        <div className="flex flex-col gap-4">
          <StepsCard
            guide={guide}
            title="Set up your account"
            stepIds={ACCOUNT_STEPS}
          />
          <EnvironmentCard guide={guide} />
        </div>
      ) : (
        <StepsCardSkeleton />
      )}
    </PageShell>
  );
}
