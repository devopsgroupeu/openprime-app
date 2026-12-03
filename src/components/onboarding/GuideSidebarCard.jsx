import { useId } from "react";
import { Link } from "react-router";
import { ArrowRight, ChevronRight, CircleCheck } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { useOnboarding } from "../../contexts/OnboardingContext";
import GuideStepPopover, { GET_STARTED } from "./GuideStepPopover";
import { StepIcon } from "./StepIcon";
import { STEPS, STEP_ORDER } from "./guideSteps";
import { useGuidePoints } from "./useGuidePoints";

// A sidebar row (AppSidebar ROW): 28 px, 8 px radius, 13 px at 80 %; the
// current step's row grows by its point line.
// From a step row's right edge to the sidebar's: the footer's px-2, the
// card's border, the list's px-1 and the sidebar's border-r. The popover
// opens 12 px beyond the sidebar, like Langdock's task card.
const POPOVER_OFFSET = 8 + 1 + 4 + 1 + 12;

const ROW =
  "flex min-h-7 w-full items-center gap-1.5 rounded-lg px-1.5 py-1 text-left text-sidebar-foreground/80 outline-none transition-[background-color] duration-(--dur-fast) hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[state=open]:bg-sidebar-accent max-md:min-h-11";

/**
 * The setup guide in the sidebar footer, above the user menu (Langdock's "Get
 * started"): a card with the progress, collapsed to its header or expanded to
 * the five steps. A step row opens its popover to the right of the sidebar
 * (above it in the mobile sheet). The current step's row shows its current
 * point on this page, so the in-page guidance stays in view. Gone when the
 * guide is done or unavailable.
 */
export default function GuideSidebarCard() {
  const guide = useOnboarding();
  const { point } = useGuidePoints();
  const { isMobile, setOpenMobile } = useSidebar();
  const id = useId();
  if (!guide?.active) return null;

  const total = STEP_ORDER.length;
  const percent = Math.round((guide.doneCount / total) * 100);
  const expanded = !guide.collapsed;
  // In the mobile sheet an action goes to the page under it.
  const closeSheet = isMobile ? () => setOpenMobile(false) : undefined;

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="rounded-lg border bg-card text-sm text-sidebar-foreground"
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? `${id}-steps` : undefined}
        onClick={() => guide.setCollapsed(expanded)}
        className="group/guide-card flex w-full flex-col gap-2.5 rounded-lg p-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset"
      >
        <span className="flex w-full items-start gap-2">
          <span className="min-w-0 flex-1">
            <span id={`${id}-title`} className="block font-semibold">
              Get started
            </span>
            <span className="block text-xs text-muted-foreground tabular-nums">
              {percent}% done
            </span>
          </span>
          <ChevronRight
            aria-hidden
            className={cn(
              "mt-px size-4 shrink-0 text-muted-foreground transition-transform duration-(--dur-fast) group-hover/guide-card:text-sidebar-foreground",
              expanded && "rotate-90",
            )}
          />
        </span>
        <span
          aria-hidden
          className="block h-1.5 w-full overflow-hidden rounded-full bg-border"
        >
          <span
            className="block h-full rounded-full bg-primary"
            style={{ width: `${percent}%` }}
          />
        </span>
      </button>

      {/* A step that ticks says so for a moment (GuideHost sets it). */}
      <div role="status">
        {guide.justDone ? (
          <p className="flex items-start gap-1.5 px-2.5 pb-2.5 text-xs">
            <CircleCheck
              className="mt-px size-3.5 shrink-0 text-primary"
              aria-hidden
            />
            <span>
              <span className="font-medium">{guide.justDone}</span> Next step
              below.
            </span>
          </p>
        ) : null}
      </div>

      {expanded ? (
        <>
          <ol id={`${id}-steps`} className="flex flex-col gap-px px-1 pb-1">
            {STEP_ORDER.map((step, index) => {
              const done = guide.steps[index].done;
              const current = step === guide.current;
              return (
                <li key={step}>
                  <GuideStepPopover
                    step={step}
                    side={isMobile ? "top" : "right"}
                    sideOffset={isMobile ? 12 : POPOVER_OFFSET}
                    onLeave={closeSheet}
                  >
                    <button
                      type="button"
                      aria-current={current ? "step" : undefined}
                      className={cn(
                        ROW,
                        current &&
                          "bg-sidebar-accent font-medium text-sidebar-foreground",
                      )}
                    >
                      {/* The space keeps "Done" and the title two words in
                          the row's name; the flex row does not render it. */}
                      <StepIcon done={done} />{" "}
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "block truncate",
                            done && "text-muted-foreground line-through",
                          )}
                        >
                          {STEPS[step].title}
                        </span>
                        {current && point ? (
                          <span className="block truncate text-xs font-normal text-muted-foreground">
                            {point.label}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </GuideStepPopover>
                </li>
              );
            })}
          </ol>
          <Link
            to={GET_STARTED}
            // Also covers tapping it on the Get started page itself, where
            // the route (and the effect in AppSidebar) does not change.
            onClick={() => setOpenMobile(false)}
            className="flex min-h-8 items-center justify-center gap-1 rounded-b-lg border-t text-xs text-sidebar-foreground/80 transition-[color,background-color] duration-(--dur-fast) outline-none hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset max-md:min-h-11"
          >
            View all steps
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </>
      ) : null}
    </section>
  );
}
