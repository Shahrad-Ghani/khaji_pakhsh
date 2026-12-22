import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

const NAME = "khaji-v12-official-23d9cb81d3";
const ID = "705f51c8e9b7059af39ea5b45c5420f32911787a85135a949cd662c8635d4be5";
const DB = "khaji_foundation_" + randomBytes(6).toString("hex");
const docker = args => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const inspect = () => {
  const item = JSON.parse(docker(["inspect", NAME]))[0];
  if (item.Id !== ID || item.State.Status !== "running") throw Error("Official isolated container is not running or identity differs");
  const bindings = item.NetworkSettings.Ports["5432/tcp"];
  if (!Array.isArray(bindings) || bindings.length !== 1 || bindings[0].HostIp !== "127.0.0.1" || !/^\d+$/.test(bindings[0].HostPort)) {
    throw Error("Expected one loopback-only PostgreSQL binding");
  }
  const port = Number(bindings[0].HostPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid port");
  const env = Object.fromEntries(item.Config.Env.map(s => { const i = s.indexOf("="); return [s.slice(0, i), s.slice(i + 1)]; }));
  if (!env.POSTGRES_PASSWORD) throw Error("Official container password unavailable");
  return { port, user: env.POSTGRES_USER || "postgres", password: env.POSTGRES_PASSWORD };
};

let created = false;
let client;
let failure = false;
let stage = "preflight";
let target;
try {
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  if (path.resolve(root).toLowerCase() !== path.resolve(process.cwd()).toLowerCase()) throw Error("Run at repository root");
  const journal = JSON.parse(fs.readFileSync("drizzle/migrations/meta/_journal.json", "utf8"));
  if (journal.entries.length !== 11 || !journal.entries.at(-1).tag.startsWith("0010_")) throw Error("Expected V1.2 journal through 0010");
  const baseline = "9fe9414c509d353955414a5361cba4146b96a2d5";
  execFileSync("git", ["merge-base", "--is-ancestor", baseline, "HEAD"]);
  const normalize = value => value.replace(/\r\n/g, "\n");
  for (const file of ["drizzle/migrations/meta/_journal.json", ...journal.entries.map(e => "drizzle/migrations/" + e.tag + ".sql")]) {
    const original = execFileSync("git", ["show", baseline + ":" + file], { encoding: "utf8" });
    if (normalize(fs.readFileSync(file, "utf8")) !== normalize(original)) throw Error("Migration content differs from V1.2 baseline: " + file);
  }
  target = inspect();
  stage = "create disposable database";
  docker(["exec", NAME, "createdb", "-U", target.user, "-T", "template0", DB]);
  created = true;
  const url = new URL("postgresql://127.0.0.1:" + target.port + "/" + DB);
  url.username = target.user;
  url.password = target.password;
  client = new Client({ connectionString: url.toString() });
  await client.connect();
  const identity = await client.query("SELECT current_database() AS name, current_setting('server_version_num') AS version");
  if (identity.rows[0].name !== DB || !/^16\d{4}$/.test(identity.rows[0].version)) throw Error("Unexpected database or PostgreSQL version");
  stage = "migrate disposable database";
  await migrate(drizzle(client), { migrationsFolder: "./drizzle/migrations", migrationsSchema: "drizzle", migrationsTable: "__drizzle_migrations" });
  const count = await client.query("SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations");
  if (count.rows[0].n !== 11) throw Error("Migration count differs");
  await client.end(); client = undefined;
  console.log("PASS official isolated container, disposable database and migrations 0000-0010");
  stage = "integration test";
  const result = spawnSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "--test", "tests/backend/foundation.integration.test.ts"], {
    cwd: process.cwd(), stdio: "inherit", timeout: 120000,
    env: { ...process.env, NODE_ENV: "development", DATABASE_URL: url.toString(),
      BETTER_AUTH_URL: "http://localhost:3000", BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
      KHAJI_FOUNDATION_TEST_DB: DB },
  });
  if (result.status !== 0 || result.error) throw Error("Integration test failed or timed out");
} catch (error) {
  failure = true;
  console.error("STOP at " + stage + ": " + (stage === "preflight" ? (error instanceof Error && !("stderr" in error) ? error.message : "preflight command failed") : "operation failed; inspect preceding test output"));
} finally {
  if (client) await client.end().catch(() => undefined);
  if (created) {
    try {
      const current = inspect();
      if (current.user !== target.user) throw Error("Container user changed");
      docker(["exec", NAME, "dropdb", "-U", target.user, DB]);
      console.log("Disposable foundation test database removed; original databases retained.");
    } catch {
      failure = true;
      console.error("STOP: disposable database cleanup failed: " + DB);
    }
  }
  process.exitCode = failure ? 1 : 0;
}
