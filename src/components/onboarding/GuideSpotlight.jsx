import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Rings the element marked data-guide={target}. While `showing`, it also dims
// the rest of the page and explains the click next to the element. Only the
// explanation takes pointer events, so the page stays usable either way.
//
// The element can move (scrolling, a growing form) or appear later (a dialog
// opening), so its position is read every frame while there is a target.

const schedule = (fn) =>
  window.requestAnimationFrame
    ? window.requestAnimationFrame(fn)
    : window.setTimeout(fn, 100);
const unschedule = (id) =>
  window.cancelAnimationFrame
    ? window.cancelAnimationFrame(id)
    : window.clearTimeout(id);

const findTarget = (target) =>
  document.querySelector(`[data-guide="${target}"]`);

// The expanded setup guide panel (GuideDock). It is drawn above the callout
// (z-70 over z-66), so the callout keeps out from under it.
const findDock = () => document.querySelector('[data-slot="guide-dock-panel"]');

const CALLOUT_WIDTH = 320;
const GAP = 14;

const GuideSpotlight = ({ target, showing, title, text, onClose, onFound }) => {
  const [rect, setRect] = useState(null);

  useEffect(() => {
    if (!target) {
      setRect(null);
      onFound?.(false);
      return undefined;
    }
    let frame;
    let last = null;
    const tick = () => {
      const box = findTarget(target)?.getBoundingClientRect();
      const visible = Boolean(box && box.width > 0 && box.height > 0);
      const dock = findDock()?.getBoundingClientRect();
      const key = visible
        ? `${box.left},${box.top},${box.width},${box.height},${dock?.left},${dock?.right},${dock?.top}`
        : "";
      if (key !== last) {
        last = key;
        setRect(
          visible
            ? {
                left: box.left,
                top: box.top,
                width: box.width,
                height: box.height,
                dock: dock
                  ? { left: dock.left, right: dock.right, top: dock.top }
                  : null,
              }
            : null,
        );
        onFound?.(visible);
      }
      frame = schedule(tick);
    };
    tick();
    return () => unschedule(frame);
  }, [target, onFound]);

  useEffect(() => {
    if (showing && target) {
      findTarget(target)?.scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
    }
  }, [showing, target]);

  useEffect(() => {
    if (!showing) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showing, onClose]);

  if (!rect) return null;

  const pad = 6;
  const left = Math.min(
    Math.max(16, rect.left),
    window.innerWidth - CALLOUT_WIDTH - 16,
  );
  // Below the element when there is room, else above. Where the callout
  // shares columns with the dock (phones, a narrow page), the room below ends
  // at the dock's top edge, unless there is no room above either.
  const { dock } = rect;
  const roomBelow = (floor) => rect.top + rect.height + GAP + 180 < floor;
  const overDock =
    dock && dock.left < left + CALLOUT_WIDTH && dock.right > left;
  const below = overDock
    ? roomBelow(dock.top) ||
      (rect.top < GAP + 180 && roomBelow(window.innerHeight))
    : roomBelow(window.innerHeight);
  const calloutStyle = below
    ? { left, top: rect.top + rect.height + pad + GAP }
    : { left, bottom: window.innerHeight - rect.top + pad + GAP };

  const box = {
    left: rect.left - pad,
    top: rect.top - pad,
    width: rect.width + pad * 2,
    height: rect.height + pad * 2,
  };

  return (
    <>
      {/* The dimming: the scrim of our overlays, cast around the ring so the
          element itself stays clear. It fades in and out (opacity only). */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none fixed z-[65] rounded-xl shadow-[0_0_0_9999px] shadow-black/15 transition-opacity duration-(--dur-base) ease-(--ease-out) dark:shadow-black/60",
          showing ? "opacity-100" : "opacity-0",
        )}
        style={box}
      />
      <div
        aria-hidden="true"
        className="guide-pulse pointer-events-none fixed z-[65] rounded-xl border-2 border-primary"
        style={box}
      />
      {showing && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="guide-callout-title"
          className="motion-enter fixed z-[66] max-w-[calc(100vw-2rem)] rounded-xl border bg-popover p-4 text-sm text-popover-foreground shadow-lg"
          style={{ ...calloutStyle, width: CALLOUT_WIDTH }}
        >
          <p id="guide-callout-title" className="font-semibold">
            {title}
          </p>
          <p className="mt-1 text-balance text-muted-foreground">{text}</p>
          <div className="mt-3 flex justify-end">
            <Button type="button" onClick={onClose}>
              Got it
            </Button>
          </div>
        </div>
      )}
    </>
  );
};

export default GuideSpotlight;
