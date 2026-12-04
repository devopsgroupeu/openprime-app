// A chart's custom values. OpenPrime does not keep their YAML text yet (D-7,
// D-8): as on main, the values dialog only marks the chart
// `customValues: true` and writes no `values` text; the wizard saves the
// services as they are, as main does.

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
 * `services` with every chart entry's `values` text left out: what Aura
 * gets (the backend reads only which charts are on). Entries without one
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
