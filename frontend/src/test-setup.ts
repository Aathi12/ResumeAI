import "@testing-library/jest-dom/vitest";
import { createElement } from "react";
import { vi } from "vitest";

if (typeof window.URL.createObjectURL !== "function") {
  Object.defineProperty(window.URL, "createObjectURL", {
    writable: true,
    value: vi.fn(() => "blob:mock-url"),
  });
}

if (typeof window.URL.revokeObjectURL !== "function") {
  Object.defineProperty(window.URL, "revokeObjectURL", {
    writable: true,
    value: vi.fn(),
  });
}

// jsdom does not implement 2D canvas context required by Chart.js on re-renders
vi.mock("react-chartjs-2", () => ({
  Bar: ({ data }: { data?: { labels?: string[] } }) =>
    createElement("canvas", {
      "data-testid": "chartjs-bar",
      "aria-label": data?.labels?.join(", ") ?? "chart",
    }),
}));
