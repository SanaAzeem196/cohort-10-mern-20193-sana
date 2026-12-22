import { expect } from "chai";
import { User } from "../src/models/User.ts";

describe("User model", (): void => {
  it("normalizes user fields and excludes passwords from serialized documents", async (): Promise<void> => {
    const user = new User({ name: "  Sana  ", email: "  SANA@example.com  ", password: "example-hash" });
    await user.validate();

    expect(user.name).to.equal("Sana");
    expect(user.email).to.equal("sana@example.com");
    expect(user.toJSON()).not.to.have.property("password");
    expect(user.toObject()).not.to.have.property("password");
    expect(User.schema.path("password").options.select).to.equal(false);
    expect(User.schema.indexes()).to.deep.include([{ email: 1 }, { unique: true }]);
  });

  it("rejects missing required fields and oversized names", async (): Promise<void> => {
    const user = new User({ name: "a".repeat(101) });
    let validationError: unknown;
    try {
      await user.validate();
    } catch (error: unknown) {
      validationError = error;
    }
    expect(validationError).to.be.instanceOf(Error);
    expect(user.errors).to.have.keys("name", "email", "password");
  });
});
