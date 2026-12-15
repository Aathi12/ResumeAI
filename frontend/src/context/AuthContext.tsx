import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  fetchCurrentUser,
  loginUser,
  registerUser,
  setUnauthorizedListener,
} from "../services/api";
import type { LoginRequest, RegisterRequest, User } from "../types/auth";
import {
  clearAccessToken,
  getAccessToken,
  isJwtExpired,
  setAccessToken,
} from "../utils/tokenStorage";

export interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: LoginRequest) => Promise<User>;
  register: (payload: RegisterRequest) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const logout = useCallback(() => {
    clearAccessToken();
    setUser(null);
  }, []);

  const restoreSession = useCallback(async () => {
    const token = getAccessToken();
    if (!token || isJwtExpired(token)) {
      clearAccessToken();
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const currentUser = await fetchCurrentUser();
      setUser(currentUser);
    } catch {
      clearAccessToken();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedListener(() => {
      setUser(null);
    });
    void restoreSession();

    return () => {
      setUnauthorizedListener(null);
    };
  }, [restoreSession]);

  const login = useCallback(async (credentials: LoginRequest): Promise<User> => {
    const response = await loginUser(credentials);
    setAccessToken(response.access_token);
    setUser(response.user);
    return response.user;
  }, []);

  const register = useCallback(async (payload: RegisterRequest): Promise<User> => {
    const response = await registerUser(payload);
    return response.user;
  }, []);

  const refreshUser = useCallback(async () => {
    const currentUser = await fetchCurrentUser();
    setUser(currentUser);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, isLoading, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
