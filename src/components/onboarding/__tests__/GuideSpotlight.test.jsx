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
    expect(document.querySelector('[data-slot="guide-ring"]')).toHaveStyle({
      top: "398px",
      height: "44px",
    });
    // 400 - 2 (ring) - 12 (gap) - 160 (card)
    expect(card).toHaveStyle({ top: "226px" });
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
