export interface TestDatabaseConfig {
  uri: string;
  databaseName: string;
}

function databaseName(uri: string): string {
  const match = /^mongodb(?:\+srv)?:\/\/[^/?#]+\/([^/?#]+)(?:\?[^#]*)?$/i.exec(uri);
  if (!match?.[1]) {
    throw new Error("Database URIs must include explicit database names");
  }

  let name: string;
  try {
    name = decodeURIComponent(match[1]);
  } catch {
    throw new Error("Database URIs must include valid database names");
  }
  if (!name || /[/\\\0]/.test(name)) {
    throw new Error("Database URIs must include valid database names");
  }
  return name;
}

export function getTestDatabaseConfig(env: NodeJS.ProcessEnv): TestDatabaseConfig {
  const uri = env.MONGODB_URI_TEST?.trim();
  const developmentUri = env.MONGODB_URI?.trim();
  if (!uri || !developmentUri) {
    throw new Error("Set both MONGODB_URI_TEST and MONGODB_URI before running backend tests");
  }
  if (uri === developmentUri) {
    throw new Error("MONGODB_URI_TEST must not equal MONGODB_URI");
  }

  const testName = databaseName(uri);
  const developmentName = databaseName(developmentUri);
  if (testName.toLowerCase() === developmentName.toLowerCase()) {
    throw new Error("Test and development database names must differ");
  }
  return { uri, databaseName: testName };
}
