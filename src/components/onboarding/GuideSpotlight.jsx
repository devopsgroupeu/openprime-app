import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { CircleCheck, ExternalLink, X } from "lucide-react";

import { Button } from "@/components/ui/button";

// Rings the element marked data-guide={target} (Langdock's highlight). While
// `showing`, a card next to it says what to do there: the point's title and
// text, Close, and Next (or Got it on the last point). Only the card takes
// pointer events, so the page stays usable; a click or a tap elsewhere, the
// focus leaving the card and the element, Escape or Close end it. A modal
// dialog over the element (the push confirm) ends it and drops the ring.
//
// The element can move (scrolling, a growing form) or appear later (a page
// loading after the click that started the highlight), so its position is
// read every frame while there is a target. `quiet` leaves out the ring while
// not showing (the guide's card is not on screen), but still reports whether
// the element is on screen. `anchorless` shows the card without a ring at
// once (the point is in another part of the wizard); a target that does not
// turn up gets the same card after a moment.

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

// The open modal dialogs (Radix dialog, alert dialog, sheet). One that does
// not hold the element covers it; the AWS dialog's own points are inside it.
const MODALS = ["dialog-content", "alert-dialog-content", "sheet-content"]
  .map((slot) => `[data-slot="${slot}"][data-state="open"]`)
  .join(", ");
const underModal = (element) =>
  [...document.querySelectorAll(MODALS)].some(
    (modal) => !element || !modal.contains(element),
  );

const reducedMotion = () =>
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

// The top of a field's own label when it sits right above the field (with
// its hint in between), so the card does not cover what the field is.
const LABEL_REACH = 80;
const labelTopOf = (element, box) => {
  const control = element.matches("input, textarea, select")
    ? element
    : element.querySelector("input, textarea, select");
  let top = box.top;
  for (const label of control?.labels ?? []) {
    const r = label.getBoundingClientRect();
    if (
      r.height > 0 &&
      r.bottom <= box.top + 1 &&
      box.top - r.bottom < LABEL_REACH
    ) {
      top = Math.min(top, r.top);
    }
  }
  return top;
};

const CARD_WIDTH = 320;
// The ring's distance from the element (its 2 px border hugs the element's
// edge, like Langdock's), the card's from the ring, the card's from the
// screen's edges, and the top bar's height (h-13).
const PAD = 2;
const GAP = 12;
const EDGE = 16;
const TOP_BAR = 52;
// How long a target may take to turn up before the card goes without it.
const LATE = 1500;

// The card stays in the content area: never under the sidebar, never over
// the top bar.
const bounds = () => {
  const box = document
    .querySelector('[data-slot="sidebar-inset"]')
    ?.getBoundingClientRect();
  const area = box && box.width > 0 ? box : null;
  return {
    left: (area?.left ?? 0) + EDGE,
    right: (area?.right ?? window.innerWidth) - EDGE,
    top: (area?.top ?? 0) + TOP_BAR + EDGE,
    bottom: window.innerHeight - EDGE,
  };
};

// Centered on the element, above it (and its label) when there is room, else
// below, else as far in as the screen allows. Without an element, at the top
// of the content area, under the top bar.
const placeCard = (rect, height) => {
  const area = bounds();
  const width = Math.min(CARD_WIDTH, area.right - area.left);
  const inside = (x) => Math.min(Math.max(x, area.left), area.right - width);
  if (!rect) {
    return {
      left: inside((area.left + area.right - width) / 2),
      top: area.top,
      width,
    };
  }
  const above = Math.min(rect.top - PAD, rect.labelTop) - GAP - height;
  const below = rect.top + rect.height + PAD + GAP;
  let top;
  if (above >= area.top) top = above;
  else if (below + height <= area.bottom) top = below;
  else top = Math.max(area.top, area.bottom - height);
  return { left: inside(rect.left + rect.width / 2 - width / 2), top, width };
};

const GuideSpotlight = ({
  target,
  showing,
  quiet = false,
  anchorless = false,
  title,
  text,
  note,
  done = false,
  action,
  nextLabel = "Got it",
  onNext,
  onClose,
  onFound,
}) => {
  const [rect, setRect] = useState(null);
  const [late, setLate] = useState(false);
  // The card has been up in this highlight (see cardShown).
  const [kept, setKept] = useState(false);
  // A modal dialog covers the element.
  const [covered, setCovered] = useState(false);
  const [height, setHeight] = useState(160);
  const card = useRef(null);
  const primary = useRef(null);
  const scrolledTo = useRef(null);
  // The card took the focus: from then on, focus leaving it ends it.
  const armed = useRef(false);
  const id = useId();

  useEffect(() => {
    if (!target) {
      setRect(null);
      setCovered(false);
      onFound?.(false);
      return undefined;
    }
    let frame;
    let last = null;
    let lastCovered = null;
    const tick = () => {
      const element = findTarget(target);
      const box = element?.getBoundingClientRect();
      const blocked = underModal(element);
      if (blocked !== lastCovered) {
        lastCovered = blocked;
        setCovered(blocked);
      }
      const visible = Boolean(
        !blocked && box && box.width > 0 && box.height > 0,
      );
      const radius = visible
        ? parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0
        : 0;
      const labelTop = visible ? labelTopOf(element, box) : 0;
      const key = visible
        ? `${box.left},${box.top},${box.width},${box.height},${radius},${labelTop}`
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
                radius,
                labelTop,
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

  // A target that does not turn up still gets its card, without a ring.
  useEffect(() => {
    setLate(false);
    if (!showing || !target) return undefined;
    const timer = setTimeout(() => setLate(true), LATE);
    return () => clearTimeout(timer);
  }, [showing, target]);

  // Into view once per point, smoothly unless the user asked for less motion.
  useEffect(() => {
    if (!showing) {
      scrolledTo.current = null;
      return;
    }
    if (!rect || scrolledTo.current === target) return;
    scrolledTo.current = target;
    findTarget(target)?.scrollIntoView({
      block: "center",
      behavior: reducedMotion() ? "auto" : "smooth",
    });
  }, [showing, target, rect]);

  // Once up, the card stays up until the highlight ends: Next to a point
  // whose element has not turned up yet moves the card off its ring instead
  // of taking it (and the focus in it) away.
  const cardShown = Boolean(showing && (rect || anchorless || late || kept));
  useEffect(() => setKept(cardShown), [cardShown]);

  // A modal dialog opened over the element (Push to git's confirm) ends it.
  useEffect(() => {
    if (showing && covered) onClose?.(false);
  }, [showing, covered, onClose]);

  // The focus goes into the card when it opens (its primary button, so Enter
  // moves on); ending it gives the focus back to where it started
  // (OnboardingContext's endShowing). An overlay still closing (the mobile
  // sheet a row was tapped in) gives the focus back to its opener when it
  // goes: take it after that, waiting half a second at most.
  useEffect(() => {
    if (!cardShown) return undefined;
    const until = Date.now() + 500;
    let frame;
    const focus = () => {
      const closing = document.querySelector(
        '[role="dialog"][data-state="closed"]',
      );
      if (closing && Date.now() < until) frame = schedule(focus);
      else {
        primary.current?.focus({ preventScroll: true });
        armed.current = true;
      }
    };
    focus();
    return () => {
      unschedule(frame);
      armed.current = false;
    };
  }, [cardShown]);

  useEffect(() => {
    if (!showing) return undefined;
    const onKey = (event) => {
      // An open menu or select closes first, and an Escape that ends an IME
      // composition is the input's.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (event.isComposing) return;
      // From the ringed field the focus stays where the user types.
      const element = target ? findTarget(target) : null;
      onClose?.(!element?.contains(event.target));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showing, target, onClose]);

  // A click elsewhere ends it; one on the element itself (typing into the
  // field it rings) does not. A touch may turn into a scroll, so only a tap
  // (its click) ends it there, as in Radix's popovers and menus. The focus
  // leaving the card and the element (Tab, Shift+Tab) ends it too.
  useEffect(() => {
    if (!cardShown) return undefined;
    const outside = (node) =>
      !card.current?.contains(node) &&
      !(target && findTarget(target)?.contains(node));
    const onClick = (event) => {
      if (outside(event.target)) onClose?.(false);
    };
    const onDown = (event) => {
      document.removeEventListener("click", onClick, true);
      if (!outside(event.target)) return;
      if (event.pointerType === "touch" || event.pointerType === "pen") {
        document.addEventListener("click", onClick, {
          capture: true,
          once: true,
        });
      } else {
        onClose?.(false);
      }
    };
    const onFocus = (event) => {
      if (armed.current && outside(event.target)) onClose?.(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("focusin", onFocus);
    };
  }, [cardShown, target, onClose]);

  useLayoutEffect(() => {
    const measured = card.current?.offsetHeight;
    if (measured && measured !== height) setHeight(measured);
  });

  const ring = rect && (showing || !quiet);
  const place = cardShown ? placeCard(rect, height) : null;

  return (
    <>
      {ring ? (
        // The ring follows the element's own radius. Its pulse (index.css)
        // stops under reduced motion and the static ring stays.
        <div
          aria-hidden="true"
          data-slot="guide-ring"
          className="guide-pulse pointer-events-none fixed z-[65] border-2 border-primary shadow-[0_0_0_4px] shadow-primary/20"
          style={{
            left: rect.left - PAD,
            top: rect.top - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            borderRadius: rect.radius + PAD,
          }}
        />
      ) : null}
      {place ? (
        <div
          ref={card}
          role="dialog"
          aria-modal="false"
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-text`}
          data-slot="guide-card"
          className="motion-enter fixed z-[66] flex flex-col gap-1 rounded-xl border bg-popover p-4 text-sm text-popover-foreground shadow-lg"
          style={place}
        >
          {/* Next changes the point in the same card, where the focus
              stays: the new point is read out from here. */}
          <div
            aria-live="polite"
            aria-atomic="true"
            className="flex flex-col gap-1"
          >
            <p className="flex items-start gap-1.5 pr-7 font-semibold">
              {done ? (
                <span role="img" aria-label="Done" className="mt-0.5 shrink-0">
                  <CircleCheck className="size-4 text-primary" aria-hidden />
                </span>
              ) : null}
              <span id={`${id}-title`}>{title}</span>
            </p>
            <p id={`${id}-text`} className="text-muted-foreground">
              {text}
            </p>
            {note ? (
              <p className="text-xs text-muted-foreground">{note}</p>
            ) : null}
          </div>
          <div className="mt-2 flex items-center justify-end gap-2">
            {action ? (
              <Button asChild variant="secondary" size="sm" className="mr-auto">
                <a
                  href={action.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={action.title}
                  onClick={action.onClick}
                >
                  {action.label}
                  <ExternalLink aria-hidden="true" />
                </a>
              </Button>
            ) : null}
            <Button ref={primary} type="button" size="sm" onClick={onNext}>
              {nextLabel}
            </Button>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Close"
            onClick={() => onClose?.(true)}
            className="absolute top-3 right-3 text-muted-foreground"
          >
            <X />
          </Button>
        </div>
      ) : null}
    </>
  );
};

export default GuideSpotlight;
