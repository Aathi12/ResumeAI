/**
 * Client-side JWT storage utility.
 *
 * Security note: The Flask backend currently issues bearer JWTs in JSON responses
 * rather than HttpOnly cookies. We store the token in sessionStorage so it persists
 * across refreshes within the active browser tab and clears automatically when the
 * tab/session closes, reducing persistent exposure compared to localStorage.
 * Because JavaScript can still read sessionStorage, XSS prevention remains essential.
 */

const TOKEN_STORAGE_KEY = "resumeai_access_token";

export function getAccessToken(): string | null {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAccessToken(token: string): void {
  try {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function clearAccessToken(): void {
  try {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function isJwtExpired(token: string): boolean {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) {
      return true;
    }
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(window.atob(padded)) as { exp?: number };
    if (typeof payload.exp !== "number") {
      return false;
    }
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}
