import mongoose from "mongoose";
import { createApp } from "./app.ts";
import { readAuthConfig } from "./config/auth.ts";
import { connectDatabase } from "./config/database.ts";
import { configureDns } from "./config/dns.ts";
import { EnvironmentConfigError, loadEnvironment } from "./config/environment.ts";
import { User } from "./models/User.ts";
import { Category } from "./models/Category.ts";
import { Note } from "./models/Note.ts";
import { logger } from "./utils/logger.ts";

async function startServer(): Promise<void> {
  loadEnvironment();
  const mongoUri = process.env.MONGODB_URI;
  const clientOrigin = process.env.CLIENT_ORIGIN;
  const port = Number(process.env.PORT ?? "5000");

  if (!mongoUri || !clientOrigin || !Number.isInteger(port) || port < 1 || port > 65535) {
    logger.error("Set MONGODB_URI and CLIENT_ORIGIN and provide a valid PORT");
    process.exitCode = 1;
    return;
  }

  const authConfig = readAuthConfig(process.env);
  configureDns(process.env.DNS_SERVERS);
  await connectDatabase(mongoUri);
  await Promise.all([User.init(), Category.init(), Note.init()]);
  logger.info({ database: mongoose.connection.name, environment: process.env.NODE_ENV ?? "unset" }, "Connected to MongoDB");
  const server = createApp(clientOrigin, authConfig).listen(port, (): void => {
    logger.info({ port }, "Server listening");
  });
  server.on("error", (error: NodeJS.ErrnoException): void => {
    logger.error({ code: error.code }, "Server failed to listen");
    process.exit(1);
  });
}

startServer().catch((error: unknown): void => {
  if (error instanceof EnvironmentConfigError) {
    logger.error(error.message);
  } else {
    logger.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "Server startup failed; check configuration and MongoDB connectivity");
  }
  process.exitCode = 1;
});
