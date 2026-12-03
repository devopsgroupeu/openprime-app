import { render, screen } from "@testing-library/react";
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
