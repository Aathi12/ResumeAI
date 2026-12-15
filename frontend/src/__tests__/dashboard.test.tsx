import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import * as api from "../services/api";
import { clearAccessToken, setAccessToken } from "../utils/tokenStorage";

function createFakeJwt(expOffsetSeconds = 3600): string {
  const header = window.btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const exp = Math.floor(Date.now() / 1000) + expOffsetSeconds;
  const payload = window.btoa(JSON.stringify({ sub: "2", exp }));
  return `${header}.${payload}.signature`;
}

describe("Dashboard & Sidebar Pages", () => {
  beforeEach(() => {
    clearAccessToken();
    vi.restoreAllMocks();
    setAccessToken(createFakeJwt(3600));
    vi.spyOn(api, "fetchCurrentUser").mockResolvedValue({
      id: 2,
      name: "Bob Developer",
      email: "bob@example.com",
      created_at: "2026-12-14T00:00:00Z",
      updated_at: "2026-12-14T00:00:00Z",
    });
  });

  it("renders dashboard with honest zero metrics and empty states when no data exists", async () => {
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([]);
    vi.spyOn(api, "fetchResumes").mockResolvedValue([]);
    vi.spyOn(api, "fetchAnalysisHistory").mockResolvedValue({
      analyses: [],
      total: 0,
      page: 1,
      per_page: 20,
    });

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole("heading", { name: /Welcome back, Bob Developer/i })
    ).toBeInTheDocument();
    expect(screen.getByText("Total Resumes Uploaded")).toBeInTheDocument();
    expect(screen.getByText("Total Resumes Analyzed")).toBeInTheDocument();
    expect(screen.getByText("Average Match Score")).toBeInTheDocument();
    expect(screen.getByText("Total Job Descriptions")).toBeInTheDocument();
    expect(await screen.findByText("No saved job descriptions yet")).toBeInTheDocument();
    expect(screen.getByText("No skill analytics yet")).toBeInTheDocument();
    expect(screen.getByText("No analyses recorded yet")).toBeInTheDocument();
  });

  it("displays real fetched jobs, resumes, and analysis metrics on the dashboard", async () => {
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([
      {
        id: 10,
        user_id: 2,
        job_title: "Full Stack Engineer",
        company_name: "CloudCorp",
        description: "React + Flask",
        location: "Remote",
        employment_type: "Full-time",
        experience_level: "Mid-level",
        created_at: "2026-12-14T09:00:00Z",
        updated_at: "2026-12-14T09:00:00Z",
      },
    ]);
    vi.spyOn(api, "fetchResumes").mockResolvedValue([
      {
        id: 3,
        user_id: 2,
        file_name: "bob_cv.pdf",
        file_size: 2048,
        page_count: 1,
        uploaded_at: "2026-12-14T08:00:00Z",
        extraction_status: "extracted",
        extraction_message: "Text extracted successfully.",
      },
    ]);
    vi.spyOn(api, "fetchAnalysisHistory").mockResolvedValue({
      analyses: [
        {
          id: 21,
          user_id: 2,
          resume_id: 3,
          job_description_id: 10,
          overall_score: 82.0,
          skill_match_score: 85.0,
          keyword_match_score: 80.0,
          similarity_score: 77.5,
          matched_skills: ["React", "Flask"],
          missing_skills: [],
          recommendations: ["Keep projects highlighted."],
          resume_file_name: "bob_cv.pdf",
          job_title: "Full Stack Engineer",
          company_name: "CloudCorp",
          disclaimer: "Estimate only.",
          created_at: "2026-12-14T10:00:00Z",
        },
      ],
      total: 1,
      page: 1,
      per_page: 20,
    });

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText("82%")).toBeInTheDocument();
    expect(screen.getByText("82.0%")).toBeInTheDocument();
    expect(screen.getByText("Saved in your workspace")).toBeInTheDocument();
    expect(screen.getByText("Across 1 analysis")).toBeInTheDocument();
  });
});
