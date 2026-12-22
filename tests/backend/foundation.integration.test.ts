import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import argon2 from "argon2";
import { sql } from "drizzle-orm";
import { pool } from "@/db/client";
import { POST as authPost } from "@/app/api/auth/[...all]/route";
import { authorizeAdminRead, runAdminMutation, type MutationResult } from "@/server/core/admin-service";
import { ServiceError } from "@/server/core/contracts";
import { runAdminApi } from "@/server/core/http";

const EXPECTED = process.env.KHAJI_FOUNDATION_TEST_DB ?? "";
const ORIGIN = "http://localhost:3000";
const password = "Disposable-only-" + randomUUID();
const hasCode = (code: string) => (error: unknown) => error instanceof ServiceError && error.code === code;

async function createAdmin(email: string, role: string) {
  const user = await pool.query(
    "INSERT INTO public.admin_users(email, display_name, is_active) VALUES ($1,'Foundation Test',true) RETURNING id::text",
    [email]
  );
  const id = String(user.rows[0].id);
  const hash = await argon2.hash(password, { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 });
  await pool.query(
    "INSERT INTO public.auth_accounts(account_id,provider_id,user_id,password) VALUES($1,'credential',$2,$3)",
    [id, id, hash]
  );
  await pool.query(
    "INSERT INTO public.admin_user_roles(admin_user_id,role_id) SELECT $1,id FROM public.roles WHERE code=$2",
    [id, role]
  );
  return id;
}

async function login(email: string): Promise<string> {
  const res = await authPost(new Request(ORIGIN + "/api/auth/sign-in/email", {
    method: "POST", headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ email, password }),
  }));
  assert.equal(res.status, 200, "real email login");
  const cookies = res.headers.getSetCookie().map(value => value.split(";", 1)[0]);
  assert.ok(cookies.length > 0, "login issued cookie");
  return cookies.join("; ");
}

function makeRequest(cookie: string, origin = ORIGIN) {
  return new Request(ORIGIN + "/api/admin/foundation-test", {
    method: "POST", headers: { cookie, origin, "content-type": "application/json" }, body: "{}",
  });
}

async function countSetting(key: string) {
  const result = await pool.query("SELECT count(*)::int AS n FROM public.site_settings WHERE setting_key=$1", [key]);
  return Number(result.rows[0].n);
}

test("actual Auth, locked RBAC, transactional audit and rollback in disposable DB", async () => {
  try {
    assert.match(EXPECTED, /^khaji_foundation_[a-f0-9]{12}$/);
    const url = new URL(process.env.DATABASE_URL ?? "");
    assert.equal(url.pathname, "/" + EXPECTED);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(new URL(process.env.BETTER_AUTH_URL ?? "").origin, ORIGIN);
    const identity = await pool.query("SELECT current_database() AS name");
    assert.equal(identity.rows[0].name, EXPECTED);
    const journal = await pool.query("SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations");
    assert.equal(journal.rows[0].n, 11);

    await assert.rejects(authorizeAdminRead(new Headers(), ["products.write"]), hasCode("UNAUTHENTICATED"));
    const superId = await createAdmin("foundation-super@example.test", "super_admin");
    const catalogId = await createAdmin("foundation-catalog@example.test", "catalog_manager");
    const superCookie = await login("foundation-super@example.test");
    const catalogCookie = await login("foundation-catalog@example.test");
    const superHeaders = new Headers({ cookie: superCookie });
    const catalogHeaders = new Headers({ cookie: catalogCookie });
    assert.equal((await authorizeAdminRead(superHeaders, ["products.write", "prices.write"])).userId, superId);
    await assert.rejects(authorizeAdminRead(catalogHeaders, ["products.write", "prices.write"]), hasCode("FORBIDDEN"));
    console.log("PASS real login and exact dual-permission policy");

    const req = makeRequest(superCookie);
    const success = await runAdminApi(req, async context => ({
      data: await runAdminMutation(req.headers, ["products.write"], context, async (tx, actor) => {
        await tx.execute(sql`INSERT INTO public.site_settings(setting_key,setting_value,updated_by)
          VALUES ('foundation.success','true'::jsonb,${Number(actor.userId)})`);
        return { value: { ok: true }, audit: [{ entityType: "setting", action: "create", after: { key: "foundation.success" } }] };
      }),
    }));
    assert.equal(success.status, 200);
    assert.equal(await countSetting("foundation.success"), 1);
    const audit = await pool.query(
      "SELECT count(*)::int AS n FROM public.audit_logs WHERE request_id=$1 AND actor_user_id=$2 AND action='create' AND after_data->>'key'='foundation.success'",
      [success.headers.get("x-request-id"), superId],
    );
    assert.equal(audit.rows[0].n, 1);
    console.log("PASS authorized business mutation and audit commit together");

    const invalidAudit = makeRequest(superCookie);
    const failed = await runAdminApi(invalidAudit, async context => ({
      data: await runAdminMutation(invalidAudit.headers, ["products.write"], context, async tx => {
        await tx.execute(sql`INSERT INTO public.site_settings(setting_key,setting_value) VALUES ('foundation.rollback','true'::jsonb)`);
        return { value: { ok: true }, audit: [] } as unknown as MutationResult<{ok: boolean}>;
      }),
    }));
    assert.equal(failed.status, 500);
    assert.equal(await countSetting("foundation.rollback"), 0);
    const noAudit = await pool.query("SELECT count(*)::int AS n FROM public.audit_logs WHERE request_id=$1", [failed.headers.get("x-request-id")]);
    assert.equal(noAudit.rows[0].n, 0);
    console.log("PASS missing audit rejects and rolls back business change");

    const conflict = makeRequest(superCookie);
    const conflictRes = await runAdminApi(conflict, async context => ({
      data: await runAdminMutation(conflict.headers, ["products.write"], context, async tx => {
        await tx.execute(sql`INSERT INTO public.site_settings(setting_key,setting_value) VALUES ('foundation.conflict','true'::jsonb)`);
        await tx.execute(sql`INSERT INTO public.site_settings(setting_key,setting_value) VALUES ('foundation.success','true'::jsonb)`);
        return { value: null, audit: [{ entityType: "setting", action: "create" }] };
      }),
    }));
    assert.equal(conflictRes.status, 409);
    assert.equal(await countSetting("foundation.conflict"), 0);
    assert.doesNotMatch(await conflictRes.text(), /site_settings|INSERT INTO/);
    console.log("PASS actual SQL constraint error mapped safely; transaction rolled back");

    let reached = false;
    const foreign = await runAdminApi(makeRequest(superCookie, "https://evil.example"), async () => {
      reached = true;
      return { data: null };
    });
    assert.equal(foreign.status, 403);
    assert.equal(reached, false);
    console.log("PASS foreign-origin business HTTP request rejected");

    // Hold an uncommitted role deletion. The ordinary auth read sees the prior
    // grant; the transaction's FOR SHARE conflicts with deletion and waits.
    const blocker = await pool.connect();
    let pending: Promise<{ok: boolean; error?: unknown}> | undefined;
    try {
      await blocker.query("BEGIN");
      await blocker.query("DELETE FROM public.admin_user_roles WHERE admin_user_id=$1", [catalogId]);
      let mutated = false;
      pending = runAdminMutation(catalogHeaders, ["products.write"], { requestId: randomUUID() }, async () => {
        mutated = true;
        return { value: null, audit: [{ entityType: "setting", action: "test" }] };
      }).then(() => ({ ok: true }), error => ({ ok: false, error }));
      let waiting = false;
      for (let i = 0; i < 50; i++) {
        const monitor = await pool.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%FOR SHARE OF ur, r, rp, p%'");
        if (monitor.rows[0].n > 0) { waiting = true; break; }
        await sleep(100);
      }
      assert.equal(waiting, true, "observed transactional RBAC lock wait");
      await blocker.query("COMMIT");
      const outcome = await pending;
      assert.equal(outcome.ok, false);
      assert.ok(hasCode("FORBIDDEN")(outcome.error));
      assert.equal(mutated, false);
      console.log("PASS concurrent grant revocation blocked then denied before mutation");
    } finally {
      await blocker.query("ROLLBACK");
      blocker.release();
      if (pending) await pending;
    }
  } finally {
    await pool.end();
  }
});
