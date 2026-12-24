import type { ReactElement } from "react";
import { Link } from "react-router-dom";

interface PolicyPageProps {
  kind: "terms" | "privacy";
}

export function PolicyPage({ kind }: PolicyPageProps): ReactElement {
  return (
    <section className="auth-policy">
      <h1>{kind === "terms" ? "Terms" : "Privacy Policy"}</h1>
      <p>Sample text for a learning project; this is not a production policy.</p>
      {kind === "terms"
        ? <p>This application is provided for learning and demonstration. Do not rely on it for important information.</p>
        : <p>The application stores account information and notes to provide its features. Do not submit sensitive information.</p>}
      <Link to="/signup">Back to sign up</Link>
    </section>
  );
}
