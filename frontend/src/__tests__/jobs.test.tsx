import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import * as api from "../services/api";
import type { JobDescriptionItem } from "../types/job";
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

const SAMPLE_JOBS: JobDescriptionItem[] = [
  {
    id: 1,
    user_id: 1,
    job_title: "Backend Python Developer",
    company_name: "LinearTech",
    description: "Build Flask REST APIs with SQLAlchemy and MySQL.",
    location: "Remote",
    employment_type: "Full-time",
    experience_level: "Senior",
    created_at: "2026-12-14T09:00:00Z",
    updated_at: "2026-12-14T09:00:00Z",
  },
  {
    id: 2,
    user_id: 1,
    job_title: "Frontend React Engineer",
    company_name: "StripeLabs",
    description: "Develop TypeScript and React 19 SaaS interfaces.",
    location: "San Francisco",
    employment_type: "Full-time",
    experience_level: "Mid-level",
    created_at: "2026-12-14T08:00:00Z",
    updated_at: "2026-12-14T08:00:00Z",
  },
];

describe("Job Descriptions Management UI", () => {
  beforeEach(() => {
    clearAccessToken();
    vi.restoreAllMocks();
    mockAuthenticatedUser();
  });

  it("renders empty state when user has no saved job descriptions", async () => {
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={["/jobs"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/No saved job descriptions yet/i)
    ).toBeInTheDocument();
  });

  it("validates create job form inputs before submitting", async () => {
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={["/jobs"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const addButtons = await screen.findAllByRole("button", {
      name: /Add Job Description/i,
    });
    fireEvent.click(addButtons[0]);

    fireEvent.click(screen.getByRole("button", { name: /Save Job Description/i }));

    expect(await screen.findByText(/Job title is required\./i)).toBeInTheDocument();
    expect(screen.getByText(/Company name is required\./i)).toBeInTheDocument();
    expect(screen.getByText(/Job description is required\./i)).toBeInTheDocument();
  });

  it("creates a new job description and renders it in the list", async () => {
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([]);
    const createSpy = vi.spyOn(api, "createJobDescription").mockResolvedValue({
      message: "Job description created successfully.",
      job: SAMPLE_JOBS[0],
    });

    render(
      <MemoryRouter initialEntries={["/jobs"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const addButtons = await screen.findAllByRole("button", {
      name: /Add Job Description/i,
    });
    fireEvent.click(addButtons[0]);

    fireEvent.change(screen.getByLabelText(/Job Title/i), {
      target: { value: "Backend Python Developer" },
    });
    fireEvent.change(screen.getByLabelText(/Company Name/i), {
      target: { value: "LinearTech" },
    });
    fireEvent.change(screen.getByLabelText(/Location/i), {
      target: { value: "Remote" },
    });
    fireEvent.change(screen.getByLabelText(/^Job Description$/i), {
      target: { value: "Build Flask REST APIs with SQLAlchemy and MySQL." },
    });

    fireEvent.click(screen.getByRole("button", { name: /Save Job Description/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText("Backend Python Developer")).toBeInTheDocument();
    expect(screen.getByText("LinearTech")).toBeInTheDocument();
  });

  it("lists jobs and filters them using the search box", async () => {
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue(SAMPLE_JOBS);

    render(
      <MemoryRouter initialEntries={["/jobs"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText("Backend Python Developer")).toBeInTheDocument();
    expect(screen.getByText("Frontend React Engineer")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Search job descriptions/i), {
      target: { value: "StripeLabs" },
    });

    expect(screen.queryByText("Backend Python Developer")).not.toBeInTheDocument();
    expect(screen.getByText("Frontend React Engineer")).toBeInTheDocument();
  });

  it("edits an existing job description and updates the list", async () => {
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([SAMPLE_JOBS[0]]);
    const updateSpy = vi.spyOn(api, "updateJobDescription").mockResolvedValue({
      message: "Job description updated successfully.",
      job: { ...SAMPLE_JOBS[0], job_title: "Principal Python Architect" },
    });

    render(
      <MemoryRouter initialEntries={["/jobs"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText("Backend Python Developer")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Edit Backend Python Developer/i })
    );
    fireEvent.change(screen.getByLabelText(/Job Title/i), {
      target: { value: "Principal Python Architect" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ job_title: "Principal Python Architect" })
      );
    });
    expect(await screen.findByText("Principal Python Architect")).toBeInTheDocument();
  });

  it("confirms and deletes a job description", async () => {
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([SAMPLE_JOBS[0]]);
    const deleteSpy = vi
      .spyOn(api, "deleteJobDescription")
      .mockResolvedValue({ message: "Job description deleted successfully." });

    render(
      <MemoryRouter initialEntries={["/jobs"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText("Backend Python Developer")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Delete Backend Python Developer/i })
    );
    expect(screen.getByText(/Are you sure you want to delete/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Confirm Delete/i }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(1);
    });
    expect(
      await screen.findByText(/No saved job descriptions yet/i)
    ).toBeInTheDocument();
  });

  it("renders API error message when loading job descriptions fails", async () => {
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
        data: { error: "Unable to load job descriptions due to a database error." },
      }
    );
    vi.spyOn(api, "fetchJobDescriptions").mockRejectedValue(axiosErr);

    render(
      <MemoryRouter initialEntries={["/jobs"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Unable to load job descriptions due to a database error\./i
    );
  });
});
