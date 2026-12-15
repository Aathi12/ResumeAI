import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "./App";
import * as api from "./services/api";

describe("LandingPage & Routing", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders the landing page sections and opens the demo modal", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("heading", { name: /Your Resume\. Your Next Opportunity\./i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Resume Analysis/i)).toBeInTheDocument();
    expect(screen.getByText(/Job Description Matching/i)).toBeInTheDocument();
    expect(screen.getByText(/Missing Skills Detection/i)).toBeInTheDocument();
    expect(screen.getByText(/Career Recommendations/i)).toBeInTheDocument();
    expect(screen.getByText(/Upload Resume/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /View Demo/i }));
    expect(
      screen.getByText(/ResumeAI Analysis Workflow Preview/i)
    ).toBeInTheDocument();
  });

  it("renders 404 page for unknown routes", () => {
    render(
      <MemoryRouter initialEntries={["/non-existent-route"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(screen.getByText(/Page not found/i)).toBeInTheDocument();
  });

  it("does not leak unused Phase 1 api helper and normalizes production API base URLs", () => {
    expect(typeof api.fetchHealthStatus).toBe("function");
    expect(api.resolveApiBaseUrl("https://resumeai-api.onrender.com", "/api")).toBe(
      "https://resumeai-api.onrender.com/api"
    );
    expect(api.resolveApiBaseUrl("https://resumeai-api.onrender.com/api/", "/api")).toBe(
      "https://resumeai-api.onrender.com/api"
    );
    expect(api.resolveApiBaseUrl("", "/api")).toBe("/api");
  });
});
