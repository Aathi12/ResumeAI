import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import * as api from "../services/api";
import type { AnalysisResultData } from "../types/analysis";
import { clearAccessToken, setAccessToken } from "../utils/tokenStorage";

function createFakeJwt(expOffsetSeconds = 3600): string {
  const header = window.btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const exp = Math.floor(Date.now() / 1000) + expOffsetSeconds;
  const payload = window.btoa(JSON.stringify({ sub: "1", exp }));
  return `${header}.${payload}.signature`;
}

function mockAuthenticatedUser() {
  setAccessToken(createFakeJwt(3600));
  vi.spyOn(api, "fetchCurrentUser").mockResolvedValue({
    id: 1,
    name: "Alice Engineer",
    email: "alice@example.com",
    created_at: "2026-12-14T00:00:00Z",
    updated_at: "2026-12-14T00:00:00Z",
  });
}

const SAMPLE_ANALYSIS: AnalysisResultData = {
  id: 42,
  user_id: 1,
  resume_id: 5,
  job_description_id: 9,
  overall_score: 76.5,
  skill_match_score: 80.0,
  keyword_match_score: 75.0,
  similarity_score: 70.0,
  matched_skills: ["Python", "Flask", "React"],
  missing_skills: ["Docker", "TypeScript"],
  recommendations: [
    "Add Docker and TypeScript only if you genuinely have experience with them.",
    "Quantify accomplishments with concrete performance metrics.",
  ],
  resume_file_name: "alice_cv.pdf",
  job_title: "Full Stack Engineer",
  company_name: "StripeLabs",
  disclaimer:
    "This score is an estimate based on resume and job description content. It does not guarantee ATS acceptance or interview selection.",
  created_at: "2026-12-14T10:30:00Z",
};

describe("Resume Analyzer & Analysis History UI", () => {
  beforeEach(() => {
    clearAccessToken();
    vi.restoreAllMocks();
    mockAuthenticatedUser();
  });

  it("loads resumes and jobs, keeps Analyze disabled until selected, shows loading, and renders results", async () => {
    vi.spyOn(api, "fetchResumes").mockResolvedValue([
      {
        id: 5,
        user_id: 1,
        file_name: "alice_cv.pdf",
        file_size: 4096,
        page_count: 1,
        uploaded_at: "2026-12-14T09:00:00Z",
        extraction_status: "extracted",
        extraction_message: "Text extracted successfully.",
      },
    ]);
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([
      {
        id: 9,
        user_id: 1,
        job_title: "Full Stack Engineer",
        company_name: "StripeLabs",
        description: "Python Flask React Docker TypeScript",
        location: "Remote",
        employment_type: "Full-time",
        experience_level: "Mid-level",
        created_at: "2026-12-14T09:00:00Z",
        updated_at: "2026-12-14T09:00:00Z",
      },
    ]);

    let resolveAnalyze!: (value: Awaited<ReturnType<typeof api.analyzeResume>>) => void;
    const analyzePromise = new Promise<Awaited<ReturnType<typeof api.analyzeResume>>>(
      (resolve) => {
        resolveAnalyze = resolve;
      }
    );
    const analyzeSpy = vi.spyOn(api, "analyzeResume").mockReturnValue(analyzePromise);

    render(
      <MemoryRouter initialEntries={["/analyzer"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const resumeSelect = await screen.findByLabelText(/Select Uploaded Resume/i);
    const jobSelect = screen.getByLabelText(/Select Saved Job Description/i);
    const analyzeButton = screen.getByRole("button", { name: /Analyze Resume/i });

    expect(analyzeButton).toBeDisabled();

    fireEvent.change(resumeSelect, { target: { value: "5" } });
    expect(analyzeButton).toBeDisabled();

    fireEvent.change(jobSelect, { target: { value: "9" } });
    expect(analyzeButton).not.toBeDisabled();

    fireEvent.click(analyzeButton);
    expect(screen.getByRole("button", { name: /Analyzing Resume/i })).toBeDisabled();
    expect(analyzeSpy).toHaveBeenCalledWith({ resume_id: 5, job_description_id: 9 });

    resolveAnalyze({
      message: "Resume analysis completed successfully.",
      analysis: SAMPLE_ANALYSIS,
    });

    const resultPanel = await screen.findByTestId("analysis-result");
    expect(resultPanel).toHaveTextContent("77%");
    expect(resultPanel).toHaveTextContent("Python");
    expect(resultPanel).toHaveTextContent("Flask");
    expect(resultPanel).toHaveTextContent("Docker");
    expect(resultPanel).toHaveTextContent("TypeScript");
    expect(resultPanel).toHaveTextContent(
      /does not guarantee ATS acceptance or interview selection/i
    );
  });

  it("renders API error message when analysis fails", async () => {
    vi.spyOn(api, "fetchResumes").mockResolvedValue([
      {
        id: 5,
        user_id: 1,
        file_name: "alice_cv.pdf",
        file_size: 4096,
        page_count: 1,
        uploaded_at: "2026-12-14T09:00:00Z",
        extraction_status: "extracted",
        extraction_message: "Text extracted successfully.",
      },
    ]);
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([
      {
        id: 9,
        user_id: 1,
        job_title: "Full Stack Engineer",
        company_name: "StripeLabs",
        description: "Python Flask",
        location: "Remote",
        employment_type: "Full-time",
        experience_level: "Mid-level",
        created_at: "2026-12-14T09:00:00Z",
        updated_at: "2026-12-14T09:00:00Z",
      },
    ]);

    const axiosErr = new axios.AxiosError(
      "Server Error",
      "ERR_BAD_RESPONSE",
      undefined,
      undefined,
      {
        status: 500,
        statusText: "Internal Server Error",
        headers: {},
        config: {} as never,
        data: { error: "Unable to complete analysis due to a database error." },
      }
    );
    vi.spyOn(api, "analyzeResume").mockRejectedValue(axiosErr);

    render(
      <MemoryRouter initialEntries={["/analyzer"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    fireEvent.change(await screen.findByLabelText(/Select Uploaded Resume/i), {
      target: { value: "5" },
    });
    fireEvent.change(screen.getByLabelText(/Select Saved Job Description/i), {
      target: { value: "9" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Analyze Resume/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Unable to complete analysis due to a database error\./i
    );
  });

  it("renders empty state on Analysis History when no records exist", async () => {
    vi.spyOn(api, "fetchAnalysisHistory").mockResolvedValue({
      analyses: [],
      total: 0,
      page: 1,
      per_page: 20,
    });

    render(
      <MemoryRouter initialEntries={["/history"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/Your analysis history is empty/i)
    ).toBeInTheDocument();
  });

  it("loads Analysis History, views details modal, and deletes with confirmation", async () => {
    vi.spyOn(api, "fetchAnalysisHistory").mockResolvedValue({
      analyses: [SAMPLE_ANALYSIS],
      total: 1,
      page: 1,
      per_page: 20,
    });
    vi.spyOn(api, "fetchAnalysisById").mockResolvedValue(SAMPLE_ANALYSIS);
    const deleteSpy = vi
      .spyOn(api, "deleteAnalysis")
      .mockResolvedValue({ message: "Analysis deleted successfully." });

    render(
      <MemoryRouter initialEntries={["/history"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText("Full Stack Engineer")).toBeInTheDocument();
    expect(screen.getByText("76.5% Match")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /View Details/i }));
    const modalResult = await screen.findByTestId("analysis-result");
    expect(modalResult).toHaveTextContent("Docker");
    fireEvent.click(screen.getByRole("button", { name: /^Close$/i }));

    fireEvent.click(
      screen.getByRole("button", { name: /Delete analysis for Full Stack Engineer/i })
    );
    expect(
      screen.getByText(/Are you sure you want to delete the analysis for/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Confirm Delete/i }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(42);
    });
    expect(
      await screen.findByText(/Your analysis history is empty/i)
    ).toBeInTheDocument();
  });

  it("downloads PDF report from AnalysisResult with loading state and cleans up object URL", async () => {
    vi.spyOn(api, "fetchResumes").mockResolvedValue([
      {
        id: 5,
        user_id: 1,
        file_name: "alice_cv.pdf",
        file_size: 4096,
        page_count: 1,
        uploaded_at: "2026-12-14T09:00:00Z",
        extraction_status: "extracted",
        extraction_message: "Text extracted successfully.",
      },
    ]);
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([
      {
        id: 9,
        user_id: 1,
        job_title: "Full Stack Engineer",
        company_name: "StripeLabs",
        description: "Python Flask",
        location: "Remote",
        employment_type: "Full-time",
        experience_level: "Mid-level",
        created_at: "2026-12-14T09:00:00Z",
        updated_at: "2026-12-14T09:00:00Z",
      },
    ]);
    vi.spyOn(api, "analyzeResume").mockResolvedValue({
      message: "Resume analysis completed successfully.",
      analysis: SAMPLE_ANALYSIS,
    });

    let resolveDownload!: (value: { blob: Blob; filename: string }) => void;
    const downloadPromise = new Promise<{ blob: Blob; filename: string }>((resolve) => {
      resolveDownload = resolve;
    });
    const downloadSpy = vi
      .spyOn(api, "downloadAnalysisReport")
      .mockReturnValue(downloadPromise);

    const createUrlSpy = vi
      .spyOn(window.URL, "createObjectURL")
      .mockReturnValue("blob:mock-report-url");
    const revokeUrlSpy = vi
      .spyOn(window.URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    render(
      <MemoryRouter initialEntries={["/analyzer"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    fireEvent.change(await screen.findByLabelText(/Select Uploaded Resume/i), {
      target: { value: "5" },
    });
    fireEvent.change(screen.getByLabelText(/Select Saved Job Description/i), {
      target: { value: "9" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Analyze Resume/i }));

    const downloadBtn = await screen.findByRole("button", {
      name: /Download PDF Report/i,
    });
    fireEvent.click(downloadBtn);

    const loadingBtn = screen.getByRole("button", { name: /Downloading PDF/i });
    expect(loadingBtn).toBeDisabled();
    expect(downloadSpy).toHaveBeenCalledWith(42);

    resolveDownload({
      blob: new Blob(["%PDF-1.4 mock"], { type: "application/pdf" }),
      filename: "resumeai-report-42-full-stack-engineer.pdf",
    });

    await waitFor(() => {
      expect(createUrlSpy).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeUrlSpy).toHaveBeenCalledWith("blob:mock-report-url");
    });
    expect(
      await screen.findByRole("button", { name: /Download PDF Report/i })
    ).not.toBeDisabled();
  });

  it("shows error state when PDF download fails and supports download inside History details modal", async () => {
    vi.spyOn(api, "fetchAnalysisHistory").mockResolvedValue({
      analyses: [SAMPLE_ANALYSIS],
      total: 1,
      page: 1,
      per_page: 20,
    });
    vi.spyOn(api, "fetchAnalysisById").mockResolvedValue(SAMPLE_ANALYSIS);

    const downloadSpy = vi
      .spyOn(api, "downloadAnalysisReport")
      .mockRejectedValueOnce(new Error("You do not have permission to access this analysis."))
      .mockResolvedValueOnce({
        blob: new Blob(["%PDF-1.4 ok"], { type: "application/pdf" }),
        filename: "resumeai-report-42.pdf",
      });

    vi.spyOn(window.URL, "createObjectURL").mockReturnValue("blob:modal-url");
    const revokeSpy = vi.spyOn(window.URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(
      <MemoryRouter initialEntries={["/history"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole("button", { name: /View Details/i }));
    const downloadBtn = await screen.findByRole("button", {
      name: /Download PDF Report/i,
    });

    fireEvent.click(downloadBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /You do not have permission to access this analysis\./i
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Download PDF Report/i })
    );
    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledTimes(2);
      expect(revokeSpy).toHaveBeenCalledWith("blob:modal-url");
    });
  });
});
