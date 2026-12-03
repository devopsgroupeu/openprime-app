import { useId, useRef, useState } from "react";
import { useLocation } from "react-router";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageShell } from "@/components/shared/page-shell";
import { ErrorState } from "@/components/shared/states";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useOnboarding } from "../contexts/OnboardingContext";
import GuideStepBody from "./onboarding/GuideStepBody";
import { ProgressRing } from "./onboarding/ProgressRing";
import { StepIcon } from "./onboarding/StepIcon";
import { STEPS, STEP_ORDER } from "./onboarding/guideSteps";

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
 * indented under the title. An action in the body that takes the user
 * elsewhere (a dialog, the repository address saved) first puts the focus on
 * the row, so a dialog gives it back there and a step that ticks does not
 * drop it.
 */
function StepRow({ step, done, current, open, onOpenChange }) {
  const trigger = useRef(null);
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
            className="group flex w-full items-center gap-3 px-3.5 py-3 text-left text-sm outline-none transition-[background-color] duration-(--dur-fast) hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset max-md:min-h-11"
          >
            {/* The space keeps "Done" and the title two words in the
                row's name; the flex row does not render it. */}
            <StepIcon done={done} size="md" />{" "}
            <span
              className={cn(
                "min-w-0 flex-1",
                current && "font-medium",
                done && "text-muted-foreground line-through",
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
        <CollapsibleContent className="pr-3.5 pb-3.5 pl-11.5">
          <GuideStepBody
            step={step}
            onAction={() => trigger.current?.focus()}
          />
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/**
 * The five steps in one card (Langdock's section): "Set up OpenPrime",
 * "N / 5", "N% done" with a small ring, then a row per step. The current
 * step is open on load; when the guide moves on (a step ticks here), the new
 * current step opens too, and so does a step another page sent the user to
 * (a click on a done step or on step 2 in the sidebar card: the navigation's
 * `state.step`). Other rows open and close on their own.
 */
function StepsCard({ guide }) {
  const id = useId();
  const location = useLocation();
  const { current, doneCount } = guide;
  const percent = Math.round((doneCount / TOTAL) * 100);
  const asked = STEP_ORDER.includes(location.state?.step)
    ? location.state.step
    : null;
  const [open, setOpen] = useState(() =>
    [...new Set([current, asked])].filter(Boolean),
  );
  const [shown, setShown] = useState(current);
  const [visit, setVisit] = useState(location.key);
  let opened = open;
  if (current !== shown) {
    setShown(current);
    if (current && !opened.includes(current)) opened = [...opened, current];
  }
  if (location.key !== visit) {
    setVisit(location.key);
    if (asked && !opened.includes(asked)) opened = [...opened, asked];
  }
  if (opened !== open) setOpen(opened);

  const toggle = (step) => (next) =>
    setOpen((list) =>
      next ? [...list, step] : list.filter((item) => item !== step),
    );

  return (
    <section aria-labelledby={`${id}-title`} className={CARD}>
      <div className="flex items-center gap-2 border-b px-3.5 py-3">
        <h2 id={`${id}-title`} className="text-md font-semibold">
          Set up OpenPrime
        </h2>
        <span className="text-sm text-muted-foreground tabular-nums">
          {doneCount} / {TOTAL}
        </span>
        <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
          {percent}% done
          <ProgressRing done={doneCount} size={16} count={false} />
        </span>
      </div>
      <ol className="divide-y divide-border">
        {STEP_ORDER.map((step, index) => (
          <StepRow
            key={step}
            step={step}
            done={guide.steps[index].done}
            current={step === current}
            open={open.includes(step)}
            onOpenChange={toggle(step)}
          />
        ))}
      </ol>
    </section>
  );
}

// Title widths of the five steps at 13 px.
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
        description="Five steps from sign-up to a running environment."
      />
      {loadError ? (
        <ErrorState
          thing="environments"
          message={loadError.message}
          requestId={loadError.requestId}
          onRetry={onRetry}
        />
      ) : ready ? (
        <StepsCard guide={guide} />
      ) : (
        <StepsCardSkeleton />
      )}
    </PageShell>
  );
}
