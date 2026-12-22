import { useState } from "react";
import type { FormEvent, ReactElement } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { AuthServiceError } from "../services/authService";
import { loginSchema, registerSchema } from "../types/auth";

interface AuthPageProps {
  mode: "login" | "register";
}

export function AuthPage({ mode }: AuthPageProps): ReactElement {
  const auth = useAuth();
  const [name, setName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [pending, setPending] = useState<boolean>(false);
  const isRegister = mode === "register";

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError("");
    const result = isRegister
      ? registerSchema.safeParse({ name, email, password })
      : loginSchema.safeParse({ email, password });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? "Please check your information.");
      return;
    }

    setPending(true);
    try {
      if ("name" in result.data && typeof result.data.name === "string") {
        await auth.register({ ...result.data, name: result.data.name });
      } else {
        await auth.login(result.data);
      }
    } catch (caught: unknown) {
      setError(caught instanceof AuthServiceError ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card">
      <h1>{isRegister ? "Create your account" : "Sign in"}</h1>
      <p>{isRegister ? "Start keeping your notes in one place." : "Welcome back to your notes."}</p>
      <form onSubmit={handleSubmit} noValidate>
        {isRegister && (
          <label>
            Name
            <input autoComplete="name" value={name} onChange={(event): void => setName(event.target.value)} />
          </label>
        )}
        <label>
          Email
          <input type="email" autoComplete="email" value={email} onChange={(event): void => setEmail(event.target.value)} />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete={isRegister ? "new-password" : "current-password"}
            value={password}
            onChange={(event): void => setPassword(event.target.value)}
          />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={pending}>
          {pending ? "Please wait..." : isRegister ? "Create account" : "Sign in"}
        </button>
      </form>
      <p>
        {isRegister ? "Already have an account? " : "New here? "}
        <Link to={isRegister ? "/login" : "/signup"}>{isRegister ? "Sign in" : "Create an account"}</Link>
      </p>
    </section>
  );
}
