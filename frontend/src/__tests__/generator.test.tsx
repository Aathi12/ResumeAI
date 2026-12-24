import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import * as api from "../services/api";
import type { GeneratedResumeDetail } from "../types/generator";
import * as downloadUtils from "../utils/download";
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
    name: "Jane Doe",
    email: "jane@example.com",
    created_at: "2026-12-20T00:00:00Z",
    updated_at: "2026-12-20T00:00:00Z",
  });
}

const SAMPLE_GENERATED: GeneratedResumeDetail = {
  id: 77,
  user_id: 1,
  original_resume_id: 5,
  job_description_id: 9,
  original_resume_file_name: "jane_cv.pdf",
  job_title: "Backend Python Engineer",
  company_name: "StripeLabs",
  version_label: "Backend Python Engineer - StripeLabs",
  ats_score: 84.5,
  original_ats_score: 72.0,
  skill_match_score: 80.0,
  keyword_match_score: 88.0,
  similarity_score: 90.5,
  matched_skills: ["Python", "Flask", "MySQL"],
  missing_skills: ["Kubernetes"],
  verified_resume_skills: ["Python", "Flask", "MySQL", "Git"],
  disclaimer:
    "This score is an estimate based on resume and job description content. It does not guarantee ATS acceptance or interview selection.",
  created_at: "2026-12-24T10:00:00Z",
  updated_at: "2026-12-24T10:00:00Z",
  job_description_text: "Python Flask MySQL Kubernetes",
  generated_text: "Jane Doe\nPROFESSIONAL SUMMARY\nBackend Software Engineer...",
  tailoring_notes: [
    "Preserved candidate identity, contact details, education records, and employment dates verbatim from the original resume.",
    "Intentionally omitted 1 target job skill(s) not present in your original resume (Kubernetes).",
  ],
  structured_content: {
    contact: {
      name: "Jane Doe",
      email: "jane@example.com",
      phone: "+1 555-234-5678",
      location: "Austin, TX",
      links: ["https://github.com/janedoe"],
    },
    summary: "Backend Software Engineer targeting the Backend Python Engineer position at StripeLabs.",
    skills: [
      { category: "Target-Role Matched Skills", items: ["Python", "Flask", "MySQL"] },
      { category: "Additional Verified Skills", items: ["Git"] },
    ],
    experience: [
      {
        title: "Backend Software Engineer",
        company: "FinCore Inc",
        dates: "Jan 2022 - Present",
        location: "",
        bullets: ["Managed and delivered Flask REST APIs serving 12000 daily requests."],
        original_bullets: ["Responsible for Flask REST APIs serving 12000 daily requests."],
      },
    ],
    projects: [],
    education: [
      {
        degree: "B.S. Computer Science",
        institution: "University of Texas",
        dates: "2016 - 2020",
        details: "",
      },
    ],
    certifications: [],
  },
};

describe("AI Resume Generator UI", () => {
  beforeEach(() => {
    clearAccessToken();
    vi.restoreAllMocks();
    mockAuthenticatedUser();
  });

  it("renders sidebar link, generates tailored resume from saved job, edits live, and downloads PDF & DOCX", async () => {
    vi.spyOn(api, "fetchResumes").mockResolvedValue([
      {
        id: 5,
        user_id: 1,
        file_name: "jane_cv.pdf",
        file_size: 4096,
        page_count: 1,
        uploaded_at: "2026-12-20T09:00:00Z",
        extraction_status: "extracted",
        extraction_message: "Text extracted successfully.",
      },
    ]);
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([
      {
        id: 9,
        user_id: 1,
        job_title: "Backend Python Engineer",
        company_name: "StripeLabs",
        description: "Python Flask MySQL Kubernetes",
        location: "Remote",
        employment_type: "Full-time",
        experience_level: "Senior",
        created_at: "2026-12-20T09:00:00Z",
        updated_at: "2026-12-20T09:00:00Z",
      },
    ]);
    vi.spyOn(api, "fetchGeneratedResumes").mockResolvedValue({
      generated_resumes: [],
      total: 0,
      page: 1,
      per_page: 1,
    });
    const generateSpy = vi
      .spyOn(api, "generateTailoredResume")
      .mockResolvedValue({
        message: "Tailored ATS resume generated successfully.",
        generated_resume: SAMPLE_GENERATED,
      });

    render(
      <MemoryRouter initialEntries={["/generator"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    // Sidebar item is present after session restores
    expect(
      await screen.findByRole("link", { name: /AI Resume Generator/i })
    ).toBeInTheDocument();

    const resumeSelect = await screen.findByLabelText(/Original Uploaded Resume/i);
    const jobSelect = await screen.findByLabelText(/Target Saved Job Description/i);
    const generateBtn = screen.getByRole("button", { name: /Generate Tailored Resume/i });

    expect(generateBtn).toBeDisabled();

    fireEvent.change(resumeSelect, { target: { value: "5" } });
    fireEvent.change(jobSelect, { target: { value: "9" } });
    expect(generateBtn).toBeEnabled();

    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(generateSpy).toHaveBeenCalledWith({
        resume_id: 5,
        job_description_id: 9,
        version_label: undefined,
      });
    });

    expect(await screen.findByTestId("ats-optimization-score")).toHaveTextContent("84.5%");
    expect(screen.getByTestId("live-resume-preview")).toHaveTextContent("Jane Doe");
    expect(screen.getByText(/Job Skills Intentionally Omitted/i)).toBeInTheDocument();

    // Editing summary immediately updates the live preview and enables Save
    const summaryInput = screen.getByLabelText(/Professional Summary/i);
    fireEvent.change(summaryInput, {
      target: { value: "Edited grounded summary highlighting Python and Flask." },
    });
    expect(screen.getByTestId("live-resume-preview")).toHaveTextContent(
      "Edited grounded summary highlighting Python and Flask."
    );

    const updatedRecord: GeneratedResumeDetail = {
      ...SAMPLE_GENERATED,
      ats_score: 86.0,
      structured_content: {
        ...SAMPLE_GENERATED.structured_content,
        summary: "Edited grounded summary highlighting Python and Flask.",
      },
    };
    const updateSpy = vi
      .spyOn(api, "updateGeneratedResume")
      .mockResolvedValue({
        message: "Tailored resume updated successfully.",
        generated_resume: updatedRecord,
      });

    fireEvent.click(screen.getByRole("button", { name: /Save Edits & Recalculate/i }));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByTestId("ats-optimization-score")).toHaveTextContent("86.0%");

    // PDF and DOCX downloads
    const pdfBlob = new Blob(["%PDF-1.4"], { type: "application/pdf" });
    const docxBlob = new Blob(["PK"], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    const pdfSpy = vi
      .spyOn(api, "downloadGeneratedResumePdf")
      .mockResolvedValue({ blob: pdfBlob, filename: "resumeai-ats-77-backend.pdf" });
    const docxSpy = vi
      .spyOn(api, "downloadGeneratedResumeDocx")
      .mockResolvedValue({ blob: docxBlob, filename: "resumeai-ats-77-backend.docx" });
    const triggerSpy = vi
      .spyOn(downloadUtils, "triggerBlobDownload")
      .mockImplementation(() => {});

    fireEvent.click(screen.getByRole("button", { name: /Download PDF/i }));
    await waitFor(() => {
      expect(pdfSpy).toHaveBeenCalledWith(77);
      expect(triggerSpy).toHaveBeenCalledWith(pdfBlob, "resumeai-ats-77-backend.pdf");
    });

    fireEvent.click(screen.getByRole("button", { name: /Download DOCX/i }));
    await waitFor(() => {
      expect(docxSpy).toHaveBeenCalledWith(77);
      expect(triggerSpy).toHaveBeenCalledWith(docxBlob, "resumeai-ats-77-backend.docx");
    });
  });

  it("supports pasting a job description, opening saved history, and deleting a generated version", async () => {
    vi.spyOn(api, "fetchResumes").mockResolvedValue([
      {
        id: 5,
        user_id: 1,
        file_name: "jane_cv.pdf",
        file_size: 4096,
        page_count: 1,
        uploaded_at: "2026-12-20T09:00:00Z",
        extraction_status: "extracted",
        extraction_message: "Text extracted successfully.",
      },
    ]);
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([]);
    vi.spyOn(api, "fetchGeneratedResumes").mockResolvedValue({
      generated_resumes: [SAMPLE_GENERATED],
      total: 1,
      page: 1,
      per_page: 1,
    });
    vi.spyOn(api, "fetchGeneratedResumeById").mockResolvedValue(SAMPLE_GENERATED);
    const deleteSpy = vi
      .spyOn(api, "deleteGeneratedResume")
      .mockResolvedValue({ message: "Generated resume deleted successfully." });
    const generateSpy = vi
      .spyOn(api, "generateTailoredResume")
      .mockResolvedValue({
        message: "Tailored ATS resume generated successfully.",
        generated_resume: SAMPLE_GENERATED,
      });

    render(
      <MemoryRouter initialEntries={["/generator"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const resumeSelect = await screen.findByLabelText(/Original Uploaded Resume/i);
    fireEvent.change(resumeSelect, { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText(/Target Job Title/i), {
      target: { value: "API Engineer" },
    });
    fireEvent.change(screen.getByLabelText(/Job Description Text/i), {
      target: { value: "Python Flask REST API" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Generate Tailored Resume/i }));
    await waitFor(() => {
      expect(generateSpy).toHaveBeenCalledWith({
        resume_id: 5,
        job_title: "API Engineer",
        company_name: "",
        job_description: "Python Flask REST API",
        version_label: undefined,
      });
    });

    // Open saved version from history
    fireEvent.click(screen.getByRole("button", { name: /View & Edit/i }));
    await waitFor(() => {
      expect(api.fetchGeneratedResumeById).toHaveBeenCalledWith(77);
    });

    // Delete generated version via confirmation modal
    fireEvent.click(
      screen.getByRole("button", {
        name: /Delete Backend Python Engineer - StripeLabs/i,
      })
    );
    expect(
      await screen.findByText(/Your original uploaded PDF resume remains permanently preserved/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Delete Version/i }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(77);
    });
  });
});
