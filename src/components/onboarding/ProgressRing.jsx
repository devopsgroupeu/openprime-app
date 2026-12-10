import { STEP_ORDER } from "./guideSteps";

/**
 * The setup guide's progress ring: track `stroke-border`, progress
 * `stroke-primary`, `done` of `total` steps (the guide's five). `count` writes "N/5" inside
 * (40 px and up); small rings leave it out and draw the track in
 * `stroke-input`, so the whole ring shows (a progress ring, not a spinner)
 * and the top bar's ring-only button stays visible. Decorative: the text
 * next to it, or the button's name, says the same.
 */
export function ProgressRing({
  done,
  total = STEP_ORDER.length,
  size = 40,
  count = true,
}) {
  const radius = 15;
  const length = 2 * Math.PI * radius;
  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="20"
        cy="20"
        r={radius}
        fill="none"
        strokeWidth={count ? 4 : 5}
        className={count ? "stroke-border" : "stroke-input"}
      />
      <circle
        cx="20"
        cy="20"
        r={radius}
        fill="none"
        strokeWidth={count ? 4 : 5}
        strokeLinecap="round"
        strokeDasharray={`${(length * done) / total} ${length}`}
        transform="rotate(-90 20 20)"
        className="stroke-primary"
      />
      {count ? (
        <text
          x="20"
          y="24"
          textAnchor="middle"
          className="fill-current text-xs font-semibold tabular-nums"
        >
          {done}/{total}
        </text>
      ) : null}
    </svg>
  );
}
