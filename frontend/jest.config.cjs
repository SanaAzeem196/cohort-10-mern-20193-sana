module.exports = {
  testEnvironment: "<rootDir>/tests/environment.cjs",
  setupFilesAfterEnv: ["<rootDir>/tests/setup.ts"],
  testTimeout: 30_000,
  transform: { "^.+\\.[jt]sx?$": "babel-jest" },
  collectCoverageFrom: ["<rootDir>/src/**/*.{ts,tsx}", "!<rootDir>/src/main.tsx"],
  coverageDirectory: "<rootDir>/coverage",
  coverageReporters: ["text", "lcov"],
  moduleNameMapper: {
    "\\.(?:jpg|jpeg|png|gif|webp|svg)$": "<rootDir>/tests/fileMock.cjs"
  }
};
