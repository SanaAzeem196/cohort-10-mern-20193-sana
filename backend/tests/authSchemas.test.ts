import { expect } from "chai";
import { loginSchema, registerSchema } from "../src/validation/authSchemas.ts";

describe("Authentication validation schemas", (): void => {
  it("normalizes registration input without changing the password", (): void => {
    const result = registerSchema.parse({
      name: "  Sana  ",
      email: "  SANA@example.com  ",
      password: " password ",
      acceptTerms: true
    });
    expect(result).to.deep.equal({ name: "Sana", email: "sana@example.com", password: " password ", acceptTerms: true });
  });

  it("rejects invalid registration data and unexpected fields", (): void => {
    expect(registerSchema.safeParse({ name: " ", email: "invalid", password: "short" }).success).to.equal(false);
    expect(registerSchema.safeParse({
      name: "Sana", email: "sana@example.com", password: "password", acceptTerms: true, role: "admin"
    }).success).to.equal(false);
  });

  it("rejects non-string credentials and passwords exceeding bcrypt's byte limit", (): void => {
    expect(loginSchema.safeParse({ email: { $ne: null }, password: "password" }).success).to.equal(false);
    expect(registerSchema.safeParse({
      name: "Sana", email: "sana@example.com", password: "é".repeat(37), acceptTerms: true
    }).success).to.equal(false);
    expect(loginSchema.safeParse({ email: "sana@example.com", password: "é".repeat(36) }).success).to.equal(true);
  });

  it("requires explicit acceptance and validates the optional remember-me flag", (): void => {
    const registration = { name: "Example", email: "example@example.invalid", password: "password" };
    expect(registerSchema.safeParse(registration).success).to.equal(false);
    expect(registerSchema.safeParse({ ...registration, acceptTerms: false }).success).to.equal(false);
    expect(registerSchema.safeParse({ ...registration, acceptTerms: true }).success).to.equal(true);
    const login = { email: registration.email, password: registration.password };
    expect(loginSchema.safeParse({ ...login, rememberMe: true }).success).to.equal(true);
    expect(loginSchema.safeParse({ ...login, rememberMe: false }).success).to.equal(true);
    expect(loginSchema.safeParse({ ...login, rememberMe: "true" }).success).to.equal(false);
  });

  it("normalizes login email and rejects unexpected fields", (): void => {
    expect(loginSchema.parse({ email: " SANA@example.com ", password: "password" }))
      .to.deep.equal({ email: "sana@example.com", password: "password" });
    expect(loginSchema.safeParse({ email: "sana@example.com", password: "password", name: "Sana" }).success)
      .to.equal(false);
  });
});
