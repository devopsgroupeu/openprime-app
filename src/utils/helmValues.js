// A chart's custom values. OpenPrime does not keep their YAML text yet (D-7,
// D-8): as on main, the values dialog only marks the chart
// `customValues: true`, and no `values` text is ever sent or saved.

/** The entry the values dialog saves: marked as having custom values. */
export const withCustomValues = (entry) => {
  const { values: _values, ...rest } = entry || {};
  return { ...rest, customValues: true };
};

// Every chart entry without its values text.
const withoutValues = (helmCharts) =>
  Object.fromEntries(
    Object.entries(helmCharts).map(([key, entry]) => {
      if (!entry || typeof entry !== "object") return [key, entry];
      const { values: _values, ...rest } = entry;
      return [key, rest];
    }),
  );

/**
 * `services` with every chart entry's `values` text left out: what the
 * wizard creates and saves, and what Aura gets. An environment stored with a
 * text (by an earlier client) loses it on its next save. Entries without one
 * serialize exactly as before.
 */
export const withoutChartValues = (services) => {
  if (!services || typeof services !== "object") return services;
  return Object.fromEntries(
    Object.entries(services).map(([name, config]) => [
      name,
      config?.helmCharts && typeof config.helmCharts === "object"
        ? { ...config, helmCharts: withoutValues(config.helmCharts) }
        : config,
    ]),
  );
};
