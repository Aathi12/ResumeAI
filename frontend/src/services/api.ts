import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import type {
  LoginRequest,
  LoginResponse,
  MeResponse,
  RegisterRequest,
  RegisterResponse,
  User,
} from "../types/auth";
import type {
  GetResumeResponse,
  ListResumesResponse,
  ResumeItem,
  ResumeTextResponse,
  UploadResumeResponse,
} from "../types/resume";
import type {
  GetJobResponse,
  JobDescriptionItem,
  JobDescriptionPayload,
  JobMutationResponse,
  ListJobsResponse,
} from "../types/job";
import type {
  AnalysisListResponse,
  AnalysisRequest,
  AnalysisResponse,
  AnalysisResultData,
  SingleAnalysisResponse,
} from "../types/analysis";
import type {
  GenerateResumeRequest,
  GenerateResumeResponse,
  GeneratedResumeDetail,
  ListGeneratedResumesResponse,
  SingleGeneratedResumeResponse,
  UpdateGeneratedResumeRequest,
} from "../types/generator";
import { clearAccessToken, getAccessToken } from "../utils/tokenStorage";

export function resolveApiBaseUrl(
  rawUrl = import.meta.env.VITE_API_BASE_URL,
  fallback = import.meta.env.DEV ? "http://127.0.0.1:5000/api" : "/api"
): string {
  const cleaned = (rawUrl || "").trim().replace(/\/+$/, "");
  if (!cleaned) {
    return fallback;
  }
  return cleaned.endsWith("/api") ? cleaned : `${cleaned}/api`;
}

const API_BASE_URL = resolveApiBaseUrl();

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

type UnauthorizedListener = () => void;
let unauthorizedListener: UnauthorizedListener | null = null;

export function setUnauthorizedListener(listener: UnauthorizedListener | null): void {
  unauthorizedListener = listener;
}

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getAccessToken();
    if (token) {
      config.headers = config.headers ?? {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    // Let the browser set multipart/form-data with the exact boundary for FormData
    if (config.data instanceof FormData && config.headers) {
      delete config.headers["Content-Type"];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url ?? "";
    const isAuthCredentialEndpoint =
      requestUrl.includes("/auth/login") || requestUrl.includes("/auth/register");

    if (status === 401 && !isAuthCredentialEndpoint) {
      clearAccessToken();
      if (unauthorizedListener) {
        unauthorizedListener();
      }
    }

    return Promise.reject(error);
  }
);

export interface HealthResponse {
  status: string;
  service: string;
  database: string;
  database_error: string | null;
}

export async function fetchHealthStatus(): Promise<HealthResponse> {
  const response = await apiClient.get<HealthResponse>("/health");
  return response.data;
}

export async function registerUser(payload: RegisterRequest): Promise<RegisterResponse> {
  const response = await apiClient.post<RegisterResponse>("/auth/register", payload);
  return response.data;
}

export async function loginUser(payload: LoginRequest): Promise<LoginResponse> {
  const response = await apiClient.post<LoginResponse>("/auth/login", payload);
  return response.data;
}

export async function fetchCurrentUser(): Promise<User> {
  const response = await apiClient.get<MeResponse>("/auth/me");
  return response.data.user;
}

export async function uploadResume(
  file: File,
  onUploadProgress?: (percent: number) => void
): Promise<UploadResumeResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await apiClient.post<UploadResumeResponse>(
    "/resumes/upload",
    formData,
    {
      timeout: 30000,
      onUploadProgress: (progressEvent) => {
        if (!onUploadProgress || !progressEvent.total) return;
        const percent = Math.min(
          100,
          Math.round((progressEvent.loaded * 100) / progressEvent.total)
        );
        onUploadProgress(percent);
      },
    }
  );
  return response.data;
}

export async function fetchResumes(): Promise<ResumeItem[]> {
  const response = await apiClient.get<ListResumesResponse>("/resumes");
  return response.data.resumes;
}

export async function fetchResumeById(id: number): Promise<ResumeItem> {
  const response = await apiClient.get<GetResumeResponse>(`/resumes/${id}`);
  return response.data.resume;
}

export async function fetchResumeText(id: number): Promise<ResumeTextResponse> {
  const response = await apiClient.get<ResumeTextResponse>(`/resumes/${id}/text`);
  return response.data;
}

export async function deleteResume(id: number): Promise<{ message: string }> {
  const response = await apiClient.delete<{ message: string }>(`/resumes/${id}`);
  return response.data;
}

export async function createJobDescription(
  payload: JobDescriptionPayload
): Promise<JobMutationResponse> {
  const response = await apiClient.post<JobMutationResponse>("/jobs", payload);
  return response.data;
}

export async function fetchJobDescriptions(
  query?: string
): Promise<JobDescriptionItem[]> {
  const params = query && query.trim() ? { q: query.trim() } : undefined;
  const response = await apiClient.get<ListJobsResponse>("/jobs", { params });
  return response.data.jobs;
}

export async function fetchJobDescriptionById(
  id: number
): Promise<JobDescriptionItem> {
  const response = await apiClient.get<GetJobResponse>(`/jobs/${id}`);
  return response.data.job;
}

export async function updateJobDescription(
  id: number,
  payload: JobDescriptionPayload
): Promise<JobMutationResponse> {
  const response = await apiClient.put<JobMutationResponse>(`/jobs/${id}`, payload);
  return response.data;
}

export async function deleteJobDescription(id: number): Promise<{ message: string }> {
  const response = await apiClient.delete<{ message: string }>(`/jobs/${id}`);
  return response.data;
}

export async function analyzeResume(
  payload: AnalysisRequest
): Promise<AnalysisResponse> {
  const response = await apiClient.post<AnalysisResponse>("/analysis/analyze", payload);
  return response.data;
}

export async function fetchAnalysisHistory(params?: {
  page?: number;
  per_page?: number;
}): Promise<AnalysisListResponse> {
  const response = await apiClient.get<AnalysisListResponse>("/analysis", { params });
  return response.data;
}

export async function fetchAnalysisById(id: number): Promise<AnalysisResultData> {
  const response = await apiClient.get<SingleAnalysisResponse>(`/analysis/${id}`);
  return response.data.analysis;
}

export async function deleteAnalysis(id: number): Promise<{ message: string }> {
  const response = await apiClient.delete<{ message: string }>(`/analysis/${id}`);
  return response.data;
}

function extractFilenameFromDisposition(
  disposition: string | undefined,
  fallbackName: string,
  requiredExtension: string
): string {
  if (!disposition) return fallbackName;
  const match = /filename\*?=(?:UTF-8''|"?)([^";\n]+)"?/i.exec(disposition);
  if (!match || !match[1]) return fallbackName;
  const rawName = match[1].trim().split(/[\\/]/).pop() || fallbackName;
  const ext = requiredExtension.startsWith(".")
    ? requiredExtension
    : `.${requiredExtension}`;
  return rawName.toLowerCase().endsWith(ext.toLowerCase())
    ? rawName
    : `${rawName}${ext}`;
}

async function downloadBlobFile(
  endpoint: string,
  fallbackFilename: string,
  requiredExtension: string
): Promise<{ blob: Blob; filename: string }> {
  try {
    const response = await apiClient.get<Blob>(endpoint, {
      responseType: "blob",
      timeout: 30000,
    });
    const disposition = response.headers?.["content-disposition"] as string | undefined;
    const filename = extractFilenameFromDisposition(
      disposition,
      fallbackFilename,
      requiredExtension
    );
    return {
      blob: response.data,
      filename,
    };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.data instanceof Blob) {
      try {
        const text = await error.response.data.text();
        const parsed = JSON.parse(text) as { error?: string; message?: string };
        if (parsed.error || parsed.message) {
          throw new Error(parsed.error || parsed.message);
        }
      } catch (inner) {
        if (inner instanceof Error && inner.message && !inner.message.includes("JSON")) {
          throw inner;
        }
      }
    }
    throw error;
  }
}

export async function downloadAnalysisReport(
  analysisId: number
): Promise<{ blob: Blob; filename: string }> {
  return downloadBlobFile(
    `/analysis/${analysisId}/report`,
    `resumeai-report-${analysisId}.pdf`,
    ".pdf"
  );
}

export async function generateTailoredResume(
  payload: GenerateResumeRequest
): Promise<GenerateResumeResponse> {
  const response = await apiClient.post<GenerateResumeResponse>(
    "/generator/generate",
    payload,
    { timeout: 30000 }
  );
  return response.data;
}

export async function fetchGeneratedResumes(params?: {
  q?: string;
  page?: number;
  per_page?: number;
}): Promise<ListGeneratedResumesResponse> {
  const response = await apiClient.get<ListGeneratedResumesResponse>("/generator", {
    params,
  });
  return response.data;
}

export async function fetchGeneratedResumeById(
  id: number
): Promise<GeneratedResumeDetail> {
  const response = await apiClient.get<SingleGeneratedResumeResponse>(
    `/generator/${id}`
  );
  return response.data.generated_resume;
}

export async function updateGeneratedResume(
  id: number,
  payload: UpdateGeneratedResumeRequest
): Promise<GenerateResumeResponse> {
  const response = await apiClient.put<GenerateResumeResponse>(
    `/generator/${id}`,
    payload,
    { timeout: 30000 }
  );
  return response.data;
}

export async function deleteGeneratedResume(
  id: number
): Promise<{ message: string }> {
  const response = await apiClient.delete<{ message: string }>(`/generator/${id}`);
  return response.data;
}

export async function downloadGeneratedResumePdf(
  generatedId: number
): Promise<{ blob: Blob; filename: string }> {
  return downloadBlobFile(
    `/generator/${generatedId}/pdf`,
    `resumeai-ats-${generatedId}.pdf`,
    ".pdf"
  );
}

export async function downloadGeneratedResumeDocx(
  generatedId: number
): Promise<{ blob: Blob; filename: string }> {
  return downloadBlobFile(
    `/generator/${generatedId}/docx`,
    `resumeai-ats-${generatedId}.docx`,
    ".docx"
  );
}
