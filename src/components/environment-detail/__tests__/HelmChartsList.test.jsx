import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HelmChartsList, { enabledCharts } from "../HelmChartsList";

describe("HelmChartsList", () => {
  // The old app saved only the "customValues" flag (and chart defaults set it):
  // without a values text the chart lists like any other, no badge.
  it("lists a chart saved with only the custom values flag like any other", () => {
    render(
      <HelmChartsList
        environment={{
          services: {
            eks: {
              enabled: true,
              helmCharts: {
                prometheusStack: { enabled: true, customValues: true },
              },
            },
          },
        }}
      />,
    );
    expect(screen.getByText("Prometheus Stack")).toBeInTheDocument();
    expect(screen.queryByText("Custom values")).toBeNull();
  });

  // Text with nothing in it is no values (another client may store it).
  it("lists a chart whose saved values are only whitespace like any other", () => {
    render(
      <HelmChartsList
        environment={{
          services: {
            eks: {
              enabled: true,
              helmCharts: {
                loki: { enabled: true, customValues: true, values: "  \n\t" },
              },
            },
          },
        }}
      />,
    );
    expect(screen.getByText("Loki")).toBeInTheDocument();
    expect(screen.queryByText("Custom values")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  // Like the wizard's Helm step and Review: Argo CD and Karpenter are always
  // installed, not chosen, so an old saved flag does not list them.
  it("leaves out the always installed charts", () => {
    const environment = {
      services: {
        eks: {
          enabled: true,
          helmCharts: {
            argocd: { enabled: true },
            karpenter: { enabled: true },
            loki: { enabled: true },
          },
        },
      },
    };
    render(<HelmChartsList environment={environment} />);

    expect(enabledCharts(environment).map(([key]) => key)).toEqual(["loki"]);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  // Like the wizard's Helm step and Review.
  it("shows the chart version as a mono tag", () => {
    render(
      <HelmChartsList
        environment={{
          services: {
            eks: {
              enabled: true,
              helmCharts: { loki: { enabled: true, version: "6.29.0" } },
            },
          },
        }}
      />,
    );
    const version = screen.getByText("6.29.0");
    expect(version).toHaveAttribute("data-variant", "tag");
    expect(version).toHaveClass("font-mono");
  });

  // OpenPrime does not keep custom values text (D-7, D-8): one stored by an
  // earlier client is not shown, and the chart lists like any other.
  it("never shows a stored values text", () => {
    render(
      <HelmChartsList
        environment={{
          services: {
            eks: {
              enabled: true,
              helmCharts: {
                prometheusStack: {
                  enabled: true,
                  customValues: true,
                  values: "grafana:\n  adminPassword: hunter2",
                },
              },
            },
          },
        }}
      />,
    );
    expect(screen.getByText("Prometheus Stack")).toBeInTheDocument();
    expect(screen.queryByText("Custom values")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText(/hunter2/)).toBeNull();
  });
});
