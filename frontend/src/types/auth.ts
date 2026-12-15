export interface User {
  id: number;
  name: string;
  email: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  message: string;
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
}

export interface RegisterResponse {
  message: string;
  user: User;
}

export interface MeResponse {
  user: User;
}

export interface ApiErrorPayload {
  error?: string;
  message?: string;
  details?: string;
  fields?: Record<string, string>;
}
