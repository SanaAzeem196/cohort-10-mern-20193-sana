import { useState } from "react";
import type { FormEvent, ReactElement } from "react";
import { ArrowRight, LockKeyhole, Mail, UserRound } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { Button } from "../components/Button";
import { Checkbox } from "../components/Checkbox";
import { TextField } from "../components/TextField";
import { useAuth } from "../context/AuthContext";
import { AuthServiceError } from "../services/authService";
import { loginSchema, registerSchema } from "../types/auth";

interface AuthPageProps {
  mode: "login" | "register";
}

type AuthField = "name" | "email" | "password" | "acceptTerms";
type FieldErrors = Partial<Record<AuthField, string>>;

export function AuthPage({ mode }: AuthPageProps): ReactElement {
  const auth = useAuth();
  const [name, setName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [acceptTerms, setAcceptTerms] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string>("");
  const [pending, setPending] = useState<boolean>(false);
  const isRegister = mode === "register";

  function clearFieldError(field: AuthField): void {
    setFieldErrors((current: FieldErrors): FieldErrors => {
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError("");
    const result = isRegister
      ? registerSchema.safeParse({ name, email, password, acceptTerms })
      : loginSchema.safeParse({ email, password, rememberMe });
    if (!result.success) {
      const errors: FieldErrors = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if ((field === "name" || field === "email" || field === "password" || field === "acceptTerms")
          && !errors[field]) {
          errors[field] = issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setPending(true);
    try {
      if ("name" in result.data) {
        await auth.register(result.data);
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
    <section className="auth-page">
      <nav className="auth-tabs" aria-label="Account access">
        <NavLink to="/signup">Sign Up</NavLink>
        <NavLink to="/login">Sign In</NavLink>
      </nav>
      <div className="auth-page__content">
        <h1>{isRegister ? "Start your first note" : "Your notes missed you"}</h1>
        <p className="auth-page__subtitle">
          {isRegister ? "Create an account to keep your notes in one place." : "Sign in to pick up from where you left off"}
        </p>
        <form className="auth-form" onSubmit={(event): void => { void handleSubmit(event); }} noValidate>
          {isRegister && (
            <TextField
              label="Full name"
              autoComplete="name"
              placeholder="Your name"
              leadingIcon={<UserRound size={18} />}
              decorated
              value={name}
              error={fieldErrors.name}
              onChange={(event): void => { setName(event.target.value); clearFieldError("name"); }}
            />
          )}
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="Email address"
            leadingIcon={<Mail size={18} />}
            decorated
            value={email}
            error={fieldErrors.email}
            onChange={(event): void => { setEmail(event.target.value); clearFieldError("email"); }}
          />
          <TextField
            label="Password"
            type="password"
            autoComplete={isRegister ? "new-password" : "current-password"}
            placeholder={isRegister ? "Create a password" : "Password"}
            hint={isRegister ? "At least 8 characters" : undefined}
            leadingIcon={<LockKeyhole size={18} />}
            decorated
            value={password}
            error={fieldErrors.password}
            onChange={(event): void => { setPassword(event.target.value); clearFieldError("password"); }}
          />
          {isRegister ? (
            <div className="auth-form__terms">
              <Checkbox
                label={<>I agree to the <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.</>}
                checked={acceptTerms}
                aria-invalid={Boolean(fieldErrors.acceptTerms)}
                aria-describedby={fieldErrors.acceptTerms ? "terms-error" : undefined}
                onChange={(event): void => { setAcceptTerms(event.target.checked); clearFieldError("acceptTerms"); }}
              />
              {fieldErrors.acceptTerms && <p id="terms-error" className="field-error" role="alert">{fieldErrors.acceptTerms}</p>}
            </div>
          ) : (
            <Checkbox
              label="Remember me"
              checked={rememberMe}
              onChange={(event): void => setRememberMe(event.target.checked)}
            />
          )}
          {error && <p className="field-error auth-form__error" role="alert">{error}</p>}
          <Button type="submit" className="auth-form__submit" loading={pending}>
            {isRegister ? "Create account" : <>Login <ArrowRight size={18} aria-hidden="true" /></>}
          </Button>
        </form>
        <p className="auth-page__switch">
          {isRegister ? "Already have an account? " : "Don't have an account? "}
          <Link to={isRegister ? "/login" : "/signup"}>{isRegister ? "Log in" : "Register"}</Link>
        </p>
      </div>
    </section>
  );
}
