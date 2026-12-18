import { existsSync } from "node:fs";

// Reads .env.local the same way Next does, without overriding variables already set.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
