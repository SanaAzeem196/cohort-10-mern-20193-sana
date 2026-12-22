import { configureDns } from "../src/config/dns.ts";
import { loadEnvironment } from "../src/config/environment.ts";
import { getTestDatabaseConfig } from "./testDatabase.ts";

loadEnvironment();
export const testDatabase = getTestDatabaseConfig(process.env);
configureDns(process.env.DNS_SERVERS);
