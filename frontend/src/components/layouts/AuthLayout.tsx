import type { ReactElement, ReactNode } from "react";
import { APP_NAME, APP_TAGLINE } from "../../constants";
import { LaurelLogo } from "../LaurelLogo";

interface AuthLayoutProps {
  children: ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps): ReactElement {
  return (
    <main className="auth-layout">
      <section className="auth-layout__panel auth-layout__panel--brand" aria-label={`${APP_NAME} information`}>
        <div className="auth-layout__brand">
          <LaurelLogo />
          <span>
            <strong>{APP_NAME}</strong>
            <small>{APP_TAGLINE}</small>
          </span>
        </div>
        <p className="auth-layout__copyright">
          &copy; {new Date().getFullYear()} {APP_NAME}. All rights reserved.
        </p>
      </section>
      <section className="auth-layout__panel auth-layout__panel--form">
        {children}
      </section>
    </main>
  );
}
