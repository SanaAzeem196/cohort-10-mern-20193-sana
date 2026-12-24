import { createContext, useContext, useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import * as authService from "../services/authService";
import type { AuthUser, LoginInput, RegisterInput } from "../types/auth";

type AuthState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; user: AuthUser | null };

interface AuthContextValue {
  state: AuthState;
  retry: () => void;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: AuthUser, section: "profile" | "settings" | "avatar") => void;
}

interface AuthProviderProps {
  children: ReactNode;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: AuthProviderProps): ReactElement {
  const [state, setState] = useState<AuthState>({ status: "loading" });
  const [attempt, setAttempt] = useState<number>(0);

  useEffect((): (() => void) => {
    let active = true;
    authService.getCurrentUser().then(
      (user: AuthUser | null): void => {
        if (active) {
          setState({ status: "ready", user });
        }
      },
      (error: unknown): void => {
        if (active) {
          setState({
            status: "error",
            message: error instanceof authService.AuthServiceError
              ? error.message
              : "Could not check your session. Please try again."
          });
        }
      }
    );
    return (): void => {
      active = false;
    };
  }, [attempt]);

  function retry(): void {
    setState({ status: "loading" });
    setAttempt((previous: number): number => previous + 1);
  }

  async function login(input: LoginInput): Promise<void> {
    const user = await authService.login(input);
    setState({ status: "ready", user });
  }

  async function register(input: RegisterInput): Promise<void> {
    const user = await authService.register(input);
    setState({ status: "ready", user });
  }

  async function logout(): Promise<void> {
    await authService.logout();
    setState({ status: "ready", user: null });
  }

  function updateUser(user: AuthUser, section: "profile" | "settings" | "avatar"): void {
    setState((current) => {
      if (current.status !== "ready" || current.user?.id !== user.id) return current;
      const patch = section === "profile"
        ? { name: user.name, phone: user.phone, location: user.location }
        : section === "settings" ? { settings: user.settings } : { avatar: user.avatar };
      return { status: "ready", user: { ...current.user, ...patch } };
    });
  }

  return (
    <AuthContext.Provider value={{ state, retry, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
