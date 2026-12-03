import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import GuideSpotlight from "../GuideSpotlight";

// jsdom lays nothing out: the field gets a box 400 px down, its label one
// right above it. The card measures 0 high in jsdom, so it is placed as 160 px
// high; the content area starts under the 52 px top bar.
const FIELD = { left: 400, top: 400, width: 200, height: 40 };
const LABEL = { left: 400, top: 360, width: 200, height: 20 };
const box = ({ left, top, width, height }) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
  x: left,
  y: top,
});

let layout;
const layOut = () => {
  const real = Element.prototype.getBoundingClientRect;
  layout = vi
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockImplementation(function measure() {
      if (this.getAttribute("data-guide") === "field") return box(FIELD);
      if (this.tagName === "LABEL") return box(LABEL);
      return real.call(this);
    });
};
afterEach(() => {
  layout?.mockRestore();
  layout = null;
});

const spotlight = (
  <GuideSpotlight
    target="field"
    showing
    title="Paste the address"
    text="Paste it here."
    onNext={() => {}}
    onClose={() => {}}
  />
);

describe("GuideSpotlight", () => {
  it("hugs the element with its ring and puts the card above it", async () => {
    layOut();
    render(
      <>
        <input aria-label="Address" data-guide="field" />
        {spotlight}
      </>,
    );
    const card = await screen.findByRole("dialog", {
      name: "Paste the address",
    });
    // Langdock's ring: 4 px larger than the element on every side.
    expect(document.querySelector('[data-slot="guide-ring"]')).toHaveStyle({
      top: "396px",
      height: "48px",
    });
    // 400 - 4 (ring) - 12 (gap) - 160 (card)
    expect(card).toHaveStyle({ top: "224px" });
  });

  // A point that asks for it (Add credentials, Open GitHub, Continue) gets
  // its card below the element, clear of what the element belongs to.
  it("puts the card below the element for a point that asks for it", async () => {
    layOut();
    render(
      <>
        <input aria-label="Address" data-guide="field" />
        <GuideSpotlight
          target="field"
          showing
          title="Paste the address"
          text="Paste it here."
          placement="below"
          onNext={() => {}}
          onClose={() => {}}
        />
      </>,
    );
    const card = await screen.findByRole("dialog", {
      name: "Paste the address",
    });
    // 400 + 40 (element) + 4 (ring) + 12 (gap)
    expect(card).toHaveStyle({ top: "456px" });
  });

  it("keeps the field's own label clear", async () => {
    layOut();
    render(
      <>
        <label htmlFor="address">Address</label>
        <input id="address" data-guide="field" />
        {spotlight}
      </>,
    );
    const card = await screen.findByRole("dialog", {
      name: "Paste the address",
    });
    // Above the label: 360 - 12 (gap) - 160 (card)
    expect(card).toHaveStyle({ top: "188px" });
  });
});

// Langdock's overlay (GETSTARTED.md 1): while the card shows next to its
// ring, the rest of the app is dimmed and a layer with a hole at the ring
// takes every click outside it.
describe("GuideSpotlight overlay", () => {
  const ring = () => document.querySelector('[data-slot="guide-ring"]');
  const catcher = () => document.querySelector('[data-slot="guide-catcher"]');

  it("dims the app around the ring and leaves a hole at it", async () => {
    layOut();
    render(
      <>
        <input aria-label="Address" data-guide="field" />
        {spotlight}
      </>,
    );
    await screen.findByRole("dialog", { name: "Paste the address" });

    expect(ring()).toHaveClass("guide-dim");
    expect(ring()).not.toHaveClass("guide-pulse");
    // The ring's box: 400 - 4 to 600 + 4 across, 400 - 4 to 440 + 4 down.
    expect(catcher().style.clipPath).toBe(
      "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 396px 396px, 396px 444px, 604px 444px, 604px 396px, 396px 396px)",
    );
    expect(catcher()).toHaveAttribute("aria-hidden", "true");
  });

  // A click on the dim ends it and reaches nothing under it: the layer is
  // still there when the click lands. The element in the hole keeps working.
  it("ends on a click on the dim, not on the element in the hole", async () => {
    layOut();
    const onClose = vi.fn();
    render(
      <>
        <input aria-label="Address" data-guide="field" />
        <GuideSpotlight
          target="field"
          showing
          title="Paste the address"
          text="Paste it here."
          onNext={() => {}}
          onClose={onClose}
        />
      </>,
    );
    await screen.findByRole("dialog", { name: "Paste the address" });

    fireEvent.pointerDown(screen.getByLabelText("Address"), {
      pointerType: "mouse",
    });
    fireEvent.click(screen.getByLabelText("Address"));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.pointerDown(catcher(), { pointerType: "mouse" });
    expect(onClose).not.toHaveBeenCalled();
    expect(catcher()).not.toBeNull();
    fireEvent.click(catcher());
    expect(onClose).toHaveBeenCalledWith(false);

    onClose.mockClear();
    fireEvent.keyDown(document.activeElement, { key: "Escape" });
    expect(onClose).toHaveBeenCalledWith(true);
  });

  // Done: the user's next click must reach what it is on (Continue, the
  // next field), so the dim and the layer go; the ring and the card stay.
  it("lifts the dim and the layer once the point is done", async () => {
    layOut();
    render(
      <>
        <input aria-label="Address" data-guide="field" />
        <GuideSpotlight
          target="field"
          showing
          done
          title="Paste the address"
          text="Paste it here."
          onNext={() => {}}
          onClose={() => {}}
        />
      </>,
    );
    await screen.findByRole("dialog", { name: "Paste the address" });
    expect(catcher()).toBeNull();
    expect(ring()).not.toHaveClass("guide-dim");
    expect(ring()).not.toHaveClass("guide-pulse");
    expect(ring()).toHaveStyle({ top: "396px" });
  });

  // The page scrolls under the top bar: the ring and the hole cover only
  // the part the page's scroller shows, never the top bar.
  it("cuts the ring and the hole at the page's scroller", async () => {
    const real = Element.prototype.getBoundingClientRect;
    let scrollerTop = 420;
    layout = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function measure() {
        if (this.getAttribute("data-guide") === "field") return box(FIELD);
        if (this.getAttribute("data-slot") === "page-scroller") {
          return box({ left: 0, top: scrollerTop, width: 1024, height: 300 });
        }
        return real.call(this);
      });
    render(
      <>
        <div data-slot="page-scroller">
          <input aria-label="Address" data-guide="field" />
        </div>
        {spotlight}
      </>,
    );
    const card = await screen.findByRole("dialog", {
      name: "Paste the address",
    });
    // The field shows from 420 to 440: the ring 4 px around that part.
    await waitFor(() =>
      expect(ring()).toHaveStyle({ top: "416px", height: "28px" }),
    );
    expect(catcher().style.clipPath).toContain("396px 416px, 396px 444px");

    // Scrolled out of the scroller: no ring and no layer, the card stays.
    scrollerTop = 460;
    await waitFor(() => expect(ring()).toBeNull());
    expect(catcher()).toBeNull();
    expect(card).toBeInTheDocument();
  });

  it("keeps the passive ring plain: no dim, no layer", async () => {
    layOut();
    render(
      <>
        <input aria-label="Address" data-guide="field" />
        <GuideSpotlight target="field" showing={false} onClose={() => {}} />
      </>,
    );
    await waitFor(() => expect(ring()).not.toBeNull());
    expect(ring()).toHaveClass("guide-pulse");
    expect(ring()).not.toHaveClass("guide-dim");
    expect(catcher()).toBeNull();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  // A card without a ring (the point is in another part of the wizard, or
  // not on the page) neither dims nor blocks: Back must stay clickable.
  it("neither dims nor blocks without a ring", async () => {
    layOut();
    const { rerender } = render(
      <>
        <button type="button">Back</button>
        <GuideSpotlight
          target="wizard-name"
          showing
          anchorless
          title="Name it"
          text="This is in part 1 of the form. Click Back to go there."
          onNext={() => {}}
          onClose={() => {}}
        />
      </>,
    );
    await screen.findByRole("dialog", { name: "Name it" });
    expect(ring()).toBeNull();
    expect(catcher()).toBeNull();

    rerender(
      <>
        <button type="button">Back</button>
        <GuideSpotlight
          target="missing"
          showing
          title="Name it"
          text="Type a short name."
          onNext={() => {}}
          onClose={() => {}}
        />
      </>,
    );
    expect(
      await screen.findByRole("dialog", { name: "Name it" }, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(ring()).toBeNull();
    expect(catcher()).toBeNull();
  });

  it("links a page the point opens with a secondary button", async () => {
    layOut();
    render(
      <>
        <input aria-label="Address" data-guide="field" />
        <GuideSpotlight
          target="field"
          showing
          title="Add it on GitHub"
          text="This opens the page on GitHub where the key goes."
          action={{
            href: "https://github.com/acme/infra/settings/keys/new",
            label: "Open deploy keys",
            title: "Open deploy keys for acme/infra",
          }}
          onNext={() => {}}
          onClose={() => {}}
        />
      </>,
    );
    const card = await screen.findByRole("dialog", {
      name: "Add it on GitHub",
    });
    expect(
      within(card).getByRole("link", { name: /Open deploy keys/ }),
    ).toHaveAttribute("data-variant", "secondary");
  });

  it("counts the points of a longer tour", async () => {
    layOut();
    const { rerender } = render(
      <>
        <input aria-label="Address" data-guide="field" />
        <GuideSpotlight
          target="field"
          showing
          title="Paste its address"
          text="Paste it here."
          progress={{ at: 2, of: 3 }}
          nextLabel="Next"
          onNext={() => {}}
          onClose={() => {}}
        />
      </>,
    );
    const card = await screen.findByRole("dialog", {
      name: "Paste its address",
    });
    expect(within(card).getByText("2 of 3")).toHaveClass("tabular-nums");

    rerender(
      <>
        <input aria-label="Address" data-guide="field" />
        {spotlight}
      </>,
    );
    expect(
      await screen.findByRole("dialog", { name: "Paste the address" }),
    ).not.toHaveTextContent(/of \d/);
  });
});

describe("GuideSpotlight ending", () => {
  const renderShown = (props = {}, extra = null) => {
    const onClose = vi.fn();
    const view = render(
      <>
        <input aria-label="Address" data-guide="field" />
        <button type="button">Elsewhere</button>
        {extra}
        <GuideSpotlight
          target="field"
          showing
          title="Paste the address"
          text="Paste it here."
          onNext={() => {}}
          onClose={onClose}
          {...props}
        />
      </>,
    );
    return { onClose, ...view };
  };
  const findCard = () =>
    screen.findByRole("dialog", { name: "Paste the address" });

  // On a touch screen a pointerdown starts every swipe: only a tap (its
  // click) ends the highlight, a scroll does not. A mouse ends it at once.
  it("ends on a tap elsewhere, not when a touch scrolls the page", async () => {
    layOut();
    const { onClose } = renderShown();
    await findCard();
    const elsewhere = screen.getByRole("button", { name: "Elsewhere" });

    fireEvent.pointerDown(elsewhere, { pointerType: "touch" });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(elsewhere);
    expect(onClose).toHaveBeenCalledWith(false);

    onClose.mockClear();
    fireEvent.pointerDown(elsewhere, { pointerType: "mouse" });
    expect(onClose).toHaveBeenCalledWith(false);
  });

  it("does not end on a touch scroll that starts on the page", async () => {
    layOut();
    const { onClose } = renderShown();
    await findCard();
    // A swipe: pointerdown, then the browser takes over (no click).
    fireEvent.pointerDown(screen.getByRole("button", { name: "Elsewhere" }), {
      pointerType: "touch",
    });
    fireEvent.pointerCancel(screen.getByRole("button", { name: "Elsewhere" }));
    // A later tap on the element itself keeps it.
    fireEvent.pointerDown(screen.getByLabelText("Address"), {
      pointerType: "touch",
    });
    fireEvent.click(screen.getByLabelText("Address"));
    expect(onClose).not.toHaveBeenCalled();
  });

  // Keyboard users: focus that leaves the card and the element (Tab,
  // Shift+Tab) ends it like a click elsewhere; focus on the element keeps it.
  it("ends when the focus leaves the card and the element", async () => {
    layOut();
    const { onClose } = renderShown();
    const card = await findCard();
    await waitFor(() =>
      expect(
        within(card).getByRole("button", { name: "Got it" }),
      ).toHaveFocus(),
    );

    act(() => screen.getByLabelText("Address").focus());
    expect(onClose).not.toHaveBeenCalled();
    act(() => screen.getByRole("button", { name: "Elsewhere" }).focus());
    expect(onClose).toHaveBeenCalledWith(false);
  });

  // DESIGN 8: the Escape that ends an IME composition is the input's.
  // Escape in the ringed field ends it but leaves the focus there.
  it("leaves an IME composition's Escape alone and keeps the focus in the field", async () => {
    layOut();
    const { onClose } = renderShown();
    await findCard();
    const field = screen.getByLabelText("Address");

    fireEvent.keyDown(field, { key: "Escape", isComposing: true });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: "Escape" });
    expect(onClose).toHaveBeenCalledWith(false);
    onClose.mockClear();
    fireEvent.keyDown(document.activeElement, { key: "Escape" });
    expect(onClose).toHaveBeenCalledWith(true);
  });

  // The push confirm opens over the ringed Push to git: the highlight ends
  // and its ring goes, instead of floating above the modal.
  it("ends and drops the ring when a modal dialog opens over the element", async () => {
    layOut();
    const { onClose, rerender } = renderShown();
    await findCard();
    expect(document.querySelector('[data-slot="guide-ring"]')).not.toBeNull();

    rerender(
      <>
        <input aria-label="Address" data-guide="field" />
        <div
          role="alertdialog"
          data-slot="alert-dialog-content"
          data-state="open"
        />
        <GuideSpotlight
          target="field"
          showing
          title="Paste the address"
          text="Paste it here."
          onNext={() => {}}
          onClose={onClose}
        />
      </>,
    );
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(false));
    expect(document.querySelector('[data-slot="guide-ring"]')).toBeNull();
  });

  // The AWS dialog's own points are inside it: its passive ring stays.
  it("keeps the passive ring on an element inside the open dialog", async () => {
    layOut();
    render(
      <div role="dialog" data-slot="dialog-content" data-state="open">
        <input aria-label="Address" data-guide="field" />
        <GuideSpotlight target="field" showing={false} onClose={() => {}} />
      </div>,
    );
    await waitFor(() =>
      expect(document.querySelector('[data-slot="guide-ring"]')).not.toBeNull(),
    );
  });
});

describe("GuideSpotlight moving on", () => {
  const point = (title, target = "field") => (
    <GuideSpotlight
      target={target}
      showing
      title={title}
      text={`${title}, here.`}
      nextLabel="Next"
      onNext={() => {}}
      onClose={() => {}}
    />
  );

  // Next to a point whose element is not there yet keeps the card (and the
  // focus on Next) instead of dropping both for a moment; the new point is
  // read out from the card's live region.
  it("keeps the card and the focus when Next moves to an element not there yet", async () => {
    layOut();
    const { rerender } = render(
      <>
        <input aria-label="Address" data-guide="field" />
        {point("Name it")}
      </>,
    );
    const card = await screen.findByRole("dialog", { name: "Name it" });
    const next = within(card).getByRole("button", { name: "Next" });
    await waitFor(() => expect(next).toHaveFocus());
    const live = card.querySelector('[aria-live="polite"]');
    expect(live).toHaveAttribute("aria-atomic", "true");

    rerender(
      <>
        <input aria-label="Address" data-guide="field" />
        {point("Copy the key", "missing")}
      </>,
    );
    expect(screen.getByRole("dialog", { name: "Copy the key" })).toBe(card);
    expect(next).toHaveFocus();
    expect(live).toHaveTextContent("Copy the key");
    expect(live).toHaveTextContent("Copy the key, here.");
    expect(document.querySelector('[data-slot="guide-ring"]')).toBeNull();
  });
});
