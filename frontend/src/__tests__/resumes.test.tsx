import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import * as api from "../services/api";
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

describe("Resume Upload & My Resumes UI", () => {
  beforeEach(() => {
    clearAccessToken();
    vi.restoreAllMocks();
    mockAuthenticatedUser();
    vi.spyOn(api, "fetchResumes").mockResolvedValue([]);
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([]);
  });

  it("renders upload page and rejects invalid non-PDF and oversized files", async () => {
    render(
      <MemoryRouter initialEntries={["/analyzer"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole("heading", { name: /Resume Upload & Text Extraction/i })
    ).toBeInTheDocument();

    const fileInput = screen.getByLabelText(/Select PDF file/i) as HTMLInputElement;

    const txtFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [txtFile] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Invalid file type\. Please select a PDF/i
    );

    const oversizedFile = new File(["%PDF-1.4"], "huge.pdf", {
      type: "application/pdf",
    });
    Object.defineProperty(oversizedFile, "size", { value: 6 * 1024 * 1024 });
    fireEvent.change(fileInput, { target: { files: [oversizedFile] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /File exceeds the 5 MB maximum upload limit\./i
    );
  });

  it("selects valid PDF, shows loading state, and renders extracted text preview on success", async () => {
    let resolveUpload!: (value: Awaited<ReturnType<typeof api.uploadResume>>) => void;
    const uploadPromise = new Promise<Awaited<ReturnType<typeof api.uploadResume>>>(
      (resolve) => {
        resolveUpload = resolve;
      }
    );
    vi.spyOn(api, "uploadResume").mockReturnValue(uploadPromise);

    render(
      <MemoryRouter initialEntries={["/analyzer"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const fileInput = (await screen.findByLabelText(/Select PDF file/i)) as HTMLInputElement;
    const pdfFile = new File(["%PDF-1.4 fake content"], "alice_cv.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(fileInput, { target: { files: [pdfFile] } });
    expect(await screen.findByText("alice_cv.pdf")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Upload & Extract Text/i }));
    expect(screen.getByRole("button", { name: /Uploading Resume/i })).toBeDisabled();

    resolveUpload({
      message: "Resume uploaded and text extracted successfully.",
      resume: {
        id: 10,
        user_id: 1,
        file_name: "alice_cv.pdf",
        file_size: 2048,
        page_count: 1,
        uploaded_at: "2026-12-14T10:00:00Z",
        extraction_status: "extracted",
        extraction_message: "Text extracted successfully.",
        extracted_text: "Python Flask React TypeScript",
      },
    });

    expect(await screen.findByText(/Python Flask React TypeScript/i)).toBeInTheDocument();
  });

  it("renders API error message when upload fails", async () => {
    const axiosErr = new axios.AxiosError(
      "Bad Request",
      "ERR_BAD_REQUEST",
      undefined,
      undefined,
      {
        status: 400,
        statusText: "Bad Request",
        headers: {},
        config: {} as never,
        data: { error: "The uploaded PDF file appears corrupted or unreadable." },
      }
    );
    vi.spyOn(api, "uploadResume").mockRejectedValue(axiosErr);

    render(
      <MemoryRouter initialEntries={["/analyzer"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const fileInput = (await screen.findByLabelText(/Select PDF file/i)) as HTMLInputElement;
    const pdfFile = new File(["%PDF-1.4 bad"], "corrupt.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(fileInput, { target: { files: [pdfFile] } });
    fireEvent.click(screen.getByRole("button", { name: /Upload & Extract Text/i }));

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(/The uploaded PDF file appears corrupted or unreadable\./i);
  });

  it("renders MyResumes empty state when user has no resumes", async () => {
    vi.spyOn(api, "fetchResumes").mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={["/resumes"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/No resumes uploaded yet/i)
    ).toBeInTheDocument();
  });

  it("renders resume list, views extracted text, and deletes after confirmation", async () => {
    vi.spyOn(api, "fetchResumes").mockResolvedValue([
      {
        id: 7,
        user_id: 1,
        file_name: "backend_resume.pdf",
        file_size: 4096,
        page_count: 2,
        uploaded_at: "2026-12-14T10:00:00Z",
        extraction_status: "extracted",
        extraction_message: "Text extracted successfully.",
      },
    ]);
    vi.spyOn(api, "fetchResumeText").mockResolvedValue({
      resume_id: 7,
      file_name: "backend_resume.pdf",
      page_count: 2,
      extraction_status: "extracted",
      extraction_message: "Text extracted successfully.",
      extracted_text: "Experienced Python & SQLAlchemy Engineer",
    });
    const deleteSpy = vi
      .spyOn(api, "deleteResume")
      .mockResolvedValue({ message: "Resume deleted successfully." });

    render(
      <MemoryRouter initialEntries={["/resumes"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText("backend_resume.pdf")).toBeInTheDocument();
    expect(screen.getByText("Text Extracted")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /View Text/i }));
    expect(
      await screen.findByText(/Experienced Python & SQLAlchemy Engineer/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Close$/i }));

    fireEvent.click(screen.getByRole("button", { name: /Delete backend_resume\.pdf/i }));
    expect(screen.getByText(/Are you sure you want to delete/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Confirm Delete/i }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(7);
    });
    expect(await screen.findByText(/No resumes uploaded yet/i)).toBeInTheDocument();
  });
});
