import { useId } from "react";
import { Link } from "react-router";
import { ArrowRight, ChevronRight, CircleCheck } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { useOnboarding } from "../../contexts/OnboardingContext";
import GuideStepList, { ProgressBar } from "./GuideStepList";
import { STEP_ORDER } from "./guideSteps";
import { GET_STARTED } from "./useGuidePoints";

// From a step row's right edge to the sidebar's: the footer's px-2, the
// card's border, the list's px-1 and the sidebar's border-r. A row's
// explanation opens 12 px beyond the sidebar, like Langdock's task card.
const CARD_OFFSET = 8 + 1 + 4 + 1 + 12;

// In the mobile sheet a row goes away with the sheet: the highlight and the
// dialogs give the focus back to the top bar's Get started entry (always
// there below md), else to the main landmark.
const persistentEntry = () =>
  document.querySelector("[data-guide-entry]") ??
  document.getElementById("main");

/**
 * The setup guide in the sidebar footer, above the user menu (Langdock's "Get
 * started"): a card with the progress, collapsed to its header or expanded to
 * the five steps (GuideStepList: hover explains a step to the right of the
 * sidebar, above it in the mobile sheet; a click shows the way). Gone when
 * the guide is done or unavailable.
 */
export default function GuideSidebarCard() {
  const guide = useOnboarding();
  const { isMobile, setOpenMobile } = useSidebar();
  const id = useId();
  if (!guide?.active) return null;

  const total = STEP_ORDER.length;
  const percent = Math.round((guide.doneCount / total) * 100);
  const expanded = !guide.collapsed;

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
        <ProgressBar percent={percent} />
      </button>

      {expanded ? (
        <>
          {/* A step that ticks says so for a moment (GuideHost sets it and
              announces it). */}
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
          <GuideStepList
            id={`${id}-steps`}
            tone="sidebar"
            side={isMobile ? "top" : "right"}
            sideOffset={isMobile ? 12 : CARD_OFFSET}
            // In the mobile sheet the way leads to the page under it.
            onGo={
              isMobile
                ? () => {
                    setOpenMobile(false);
                    return persistentEntry();
                  }
                : undefined
            }
            // Capped, so on a short screen the user menu below stays in
            // reach; the steps scroll inside (pt-0.5 keeps the first row's
            // focus ring clear of the edge).
            className="max-h-[40svh] overflow-y-auto px-1 pt-0.5 pb-1"
          />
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
