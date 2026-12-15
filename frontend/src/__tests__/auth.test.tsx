import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import * as api from "../services/api";
import { clearAccessToken, getAccessToken, setAccessToken } from "../utils/tokenStorage";

function createFakeJwt(expOffsetSeconds = 3600): string {
  const header = window.btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const exp = Math.floor(Date.now() / 1000) + expOffsetSeconds;
  const payload = window.btoa(JSON.stringify({ sub: "1", exp }));
  return `${header}.${payload}.signature`;
}

describe("Authentication UI, Context & API Error Handling", () => {
  beforeEach(() => {
    clearAccessToken();
    vi.restoreAllMocks();
    vi.spyOn(api, "fetchJobDescriptions").mockResolvedValue([]);
    vi.spyOn(api, "fetchResumes").mockResolvedValue([]);
    vi.spyOn(api, "fetchAnalysisHistory").mockResolvedValue({
      analyses: [],
      total: 0,
      page: 1,
      per_page: 20,
    });
  });

  it("validates login form inputs and toggles password visibility", () => {
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign In/i }));
    expect(screen.getByText(/Email address is required\./i)).toBeInTheDocument();
    expect(screen.getByText(/Password is required\./i)).toBeInTheDocument();

    const passwordInput = screen.getByLabelText("Password") as HTMLInputElement;
    expect(passwordInput.type).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: /Show password/i }));
    expect(passwordInput.type).toBe("text");

    fireEvent.click(screen.getByRole("button", { name: /Hide password/i }));
    expect(passwordInput.type).toBe("password");
  });

  it("validates registration form inputs including password confirmation", () => {
    render(
      <MemoryRouter initialEntries={["/register"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: "A" } });
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: "invalid-email" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "short" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "different" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    expect(
      screen.getByText(/Full name must be at least 2 characters\./i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Please enter a valid email address\./i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Password must be at least 8 characters\./i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Passwords do not match\./i)).toBeInTheDocument();
  });

  it("displays API error messages on failed login", async () => {
    const axiosErr = new axios.AxiosError("Unauthorized", "ERR_BAD_REQUEST", undefined, undefined, {
      status: 401,
      statusText: "Unauthorized",
      headers: {},
      config: {} as never,
      data: { error: "Invalid email or password." },
    });
    vi.spyOn(api, "loginUser").mockRejectedValue(axiosErr);

    render(
      <MemoryRouter initialEntries={["/login"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "WrongPass123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Sign In/i }));

    expect(
      await screen.findByText(/Invalid email or password\./i)
    ).toBeInTheDocument();
  });

  it("redirects unauthenticated users from protected dashboard to login", async () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole("heading", { name: /Sign in to your account/i })
    ).toBeInTheDocument();
  });

  it("restores authenticated session via /api/auth/me and clears expired tokens", async () => {
    const expiredToken = createFakeJwt(-60);
    setAccessToken(expiredToken);

    const meSpy = vi.spyOn(api, "fetchCurrentUser");

    const { unmount } = render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole("heading", { name: /Sign in to your account/i })
    ).toBeInTheDocument();
    expect(meSpy).not.toHaveBeenCalled();
    expect(getAccessToken()).toBeNull();
    unmount();

    const validToken = createFakeJwt(3600);
    setAccessToken(validToken);
    meSpy.mockResolvedValue({
      id: 1,
      name: "Alice Engineer",
      email: "alice@example.com",
      created_at: "2026-12-14T00:00:00Z",
      updated_at: "2026-12-14T00:00:00Z",
    });

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole("heading", { name: /Welcome back, Alice Engineer/i })
    ).toBeInTheDocument();
  });

  it("logs out user, clears token, and redirects to login", async () => {
    setAccessToken(createFakeJwt(3600));
    vi.spyOn(api, "fetchCurrentUser").mockResolvedValue({
      id: 1,
      name: "Alice Engineer",
      email: "alice@example.com",
      created_at: "2026-12-14T00:00:00Z",
      updated_at: "2026-12-14T00:00:00Z",
    });

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole("heading", { name: /Welcome back, Alice Engineer/i })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /User profile menu/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Logout/i }));

    await waitFor(() => {
      expect(getAccessToken()).toBeNull();
    });
    expect(
      await screen.findByRole("heading", { name: /Sign in to your account/i })
    ).toBeInTheDocument();
  });
});
