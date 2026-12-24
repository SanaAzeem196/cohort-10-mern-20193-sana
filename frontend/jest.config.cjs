module.exports = {
  testEnvironment: "jsdom",
  setupFilesAfterEnv: ["<rootDir>/tests/setup.ts"],
  transform: { "^.+\\.[jt]sx?$": "babel-jest" },
  moduleNameMapper: {
    "\\.(?:jpg|jpeg|png|gif|webp|svg)$": "<rootDir>/tests/fileMock.cjs"
  }
};
