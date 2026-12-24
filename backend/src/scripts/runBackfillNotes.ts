import mongoose from "mongoose";
import { connectDatabase } from "../config/database.ts";
import { configureDns } from "../config/dns.ts";
import { loadEnvironment } from "../config/environment.ts";
import { logger } from "../utils/logger.ts";
import { backfillNotes } from "./backfillNotes.ts";

async function run(): Promise<void> {
  loadEnvironment();
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("Set MONGODB_URI before running the backfill");
  }
  configureDns(process.env.DNS_SERVERS);
  try {
    await connectDatabase(uri);
    const result = await backfillNotes();
    logger.info(result, "Notes backfill finished");
    if (result.skipped > 0) {
      process.exitCode = 1;
      logger.warn("Some notes changed during backfill; run it again");
    }
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((error: unknown): void => {
  logger.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "Notes backfill failed");
  process.exitCode = 1;
});
