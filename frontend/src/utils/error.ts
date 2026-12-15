import axios from "axios";
import type { ApiErrorPayload } from "../types/auth";

export interface ParsedApiError {
  message: string;
  fields?: Record<string, string>;
  status?: number;
}

const STATUS_FALLBACK_MESSAGES: Record<number, string> = {
  400: "Invalid request. Please check your input and try again.",
  401: "Your session has expired or is unauthorized. Please sign in again.",
  403: "You do not have permission to access this resource.",
  404: "The requested resource was not found.",
  413: "Uploaded file exceeds the 5 MB size limit.",
  429: "Too many requests. Please wait a moment and try again.",
  500: "A server error occurred. Please try again later.",
};

export function parseApiError(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): ParsedApiError {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const status = error.response?.status;
    const data = error.response?.data;

    if (!error.response) {
      return {
        message: "Unable to reach the server. Please check that the backend is running.",
      };
    }

    const statusFallback = (status && STATUS_FALLBACK_MESSAGES[status]) || fallback;

    if (data && typeof data === "object") {
      return {
        message: data.error || data.message || statusFallback,
        fields: data.fields,
        status,
      };
    }

    return {
      message: statusFallback,
      status,
    };
  }

  if (error instanceof Error && error.message) {
    return { message: error.message };
  }

  return { message: fallback };
}
