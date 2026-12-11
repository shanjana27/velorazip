import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { authApi } from "@/services/api";
import type { User } from "@/types";

type AuthStatus = "loading" | "anonymous" | "authenticated";

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  updateProfile: (profile: Partial<Pick<User, "name" | "company_name" | "phone" | "company_address" | "delivery_address">>) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState(() => window.sessionStorage.getItem("velora-auth-token"));
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>(token ? "loading" : "anonymous");

  useEffect(() => {
    let active = true;
    if (!token) {
      setUser(null);
      setStatus("anonymous");
      return () => {
        active = false;
      };
    }

    setStatus("loading");
    authApi.me()
      .then((authenticatedUser) => {
        if (!active) return;
        setUser(authenticatedUser);
        setStatus("authenticated");
      })
      .catch(() => {
        if (!active) return;
        window.sessionStorage.removeItem("velora-auth-token");
        setToken(null);
        setUser(null);
        setStatus("anonymous");
      });

    return () => {
      active = false;
    };
  }, [token]);

  const acceptAuth = useCallback((auth: { token: string; user: User }) => {
    window.sessionStorage.setItem("velora-auth-token", auth.token);
    setUser(auth.user);
    setToken(auth.token);
    setStatus("authenticated");
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const auth = await authApi.login(email, password);
    acceptAuth(auth);
    return auth.user;
  }, [acceptAuth]);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const auth = await authApi.register(name, email, password);
    acceptAuth(auth);
    return auth.user;
  }, [acceptAuth]);

  const updateProfile = useCallback(async (
    profile: Partial<Pick<User, "name" | "company_name" | "phone" | "company_address" | "delivery_address">>
  ) => {
    const updatedUser = await authApi.updateProfile(profile);
    setUser(updatedUser);
    return updatedUser;
  }, []);

  const logout = useCallback(() => {
    window.sessionStorage.removeItem("velora-auth-token");
    setToken(null);
    setUser(null);
    setStatus("anonymous");
  }, []);

  const value = useMemo(
    () => ({ status, user, login, register, updateProfile, logout }),
    [status, user, login, register, updateProfile, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
