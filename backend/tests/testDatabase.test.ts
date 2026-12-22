import { expect } from "chai";
import { getTestDatabaseConfig } from "./testDatabase.ts";

describe("Test database safeguards", (): void => {
  const developmentUri = "mongodb+srv://example.invalid/notes_app";
  const testUri = "mongodb+srv://example.invalid/notes_app_test";

  it("requires both database settings", (): void => {
    expect(() => getTestDatabaseConfig({ MONGODB_URI: developmentUri })).to.throw("Set both");
    expect(() => getTestDatabaseConfig({ MONGODB_URI_TEST: testUri })).to.throw("Set both");
  });

  it("rejects identical URIs and equivalent database names with different options", (): void => {
    expect(() => getTestDatabaseConfig({ MONGODB_URI: developmentUri, MONGODB_URI_TEST: developmentUri }))
      .to.throw("must not equal");
    expect(() => getTestDatabaseConfig({
      MONGODB_URI: developmentUri,
      MONGODB_URI_TEST: "mongodb+srv://example.invalid/NOTES_APP?retryWrites=true"
    })).to.throw("database names must differ");
  });

  it("rejects missing or ambiguous database names", (): void => {
    for (const uri of ["mongodb+srv://example.invalid/", "mongodb+srv://example.invalid/a%2Fb", "invalid"]) {
      expect(() => getTestDatabaseConfig({ MONGODB_URI: developmentUri, MONGODB_URI_TEST: uri })).to.throw();
    }
  });

  it("accepts explicitly named separate databases", (): void => {
    expect(getTestDatabaseConfig({ MONGODB_URI: developmentUri, MONGODB_URI_TEST: testUri }))
      .to.deep.equal({ uri: testUri, databaseName: "notes_app_test" });
  });
});
