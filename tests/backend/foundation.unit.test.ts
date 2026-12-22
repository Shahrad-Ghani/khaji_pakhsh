import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  ServiceError, normalizeServiceError, positiveSafeInteger, toDecimalString,
  assertAllPermissions, normalizeAuditEvent, normalizeJsonResult, type JsonValue, type RequiredPermissions,
} from "../../src/server/core/contracts";
import {
  readJsonBody, parseInput, assertAdminRequestOrigin, runAdminApi,
} from "../../src/server/core/http";

const isCode = (code: string) => (error: unknown) =>
  error instanceof ServiceError && error.code === code;

test("decimal strings are lossless within the current Drizzle safe-integer contract", () => {
  assert.equal(positiveSafeInteger("9007199254740991"), Number.MAX_SAFE_INTEGER);
  assert.equal(toDecimalString(100000), "100000");
  for (const value of ["9007199254740992", "01", "0", "-1", "1.1", "1e2", " 1", 1, null]) {
    assert.throws(() => positiveSafeInteger(value), isCode("VALIDATION_FAILED"));
  }
  assert.throws(() => toDecimalString(9007199254740992), isCode("INTERNAL"));
});

test("permissions use exact AND semantics, not role names or wildcard", () => {
  assertAllPermissions(["products.write", "prices.write"], ["products.write", "prices.write"]);
  assert.throws(() => assertAllPermissions(["products.write"], ["products.write", "prices.write"]), isCode("FORBIDDEN"));
  assert.throws(() => assertAllPermissions(["super_admin", "*"], ["products.write"]), isCode("FORBIDDEN"));
  assert.throws(() => assertAllPermissions([], [] as unknown as RequiredPermissions), isCode("INTERNAL"));
});

test("wrapped PostgreSQL errors produce safe public error codes", () => {
  const err = normalizeServiceError({ cause: { code: "23505", detail: "SECRET_VALUE" } });
  assert.equal(err.status, 409);
  assert.equal(err.code, "CONFLICT");
  assert.doesNotMatch(err.message, /SECRET_VALUE/);
  assert.equal(normalizeServiceError({ cause: { code: "40P01" } }).code, "RETRYABLE_CONFLICT");
  assert.equal(normalizeServiceError(new Error("SECRET_URL")).code, "INTERNAL");
});

test("audit data is validated, detached, JSON-safe and rejects secret keys", () => {
  const source = { amount: "120000", unit: "m" };
  const entry = normalizeAuditEvent({ entityType: "product", entityId: "1", action: "price.update", after: source });
  source.amount = "200000";
  assert.equal(entry.afterData?.amount, "120000");
  assert.equal(entry.entityId, 1);
  assert.throws(() => normalizeAuditEvent({ entityType: "product", action: "create", after: { nested: { password_hash: "x" } } }), isCode("INTERNAL"));
  assert.throws(() => normalizeAuditEvent({ entityType: "product", action: "create", after: { amount: Number.MAX_SAFE_INTEGER + 1 } }), isCode("INTERNAL"));
  assert.throws(() => normalizeAuditEvent({ entityType: "product", action: "create", after: { large: "a".repeat(33000) } }), isCode("INTERNAL"));
  assert.throws(() => normalizeAuditEvent({ entityType: undefined as unknown as string, action: "create" }), isCode("INTERNAL"));
});

test("JSON DTOs reject non-JSON and rounded integer values before serialization", () => {
  assert.deepEqual(normalizeJsonResult({ id: "1", amount: "120000" }), { id: "1", amount: "120000" });
  assert.throws(() => normalizeJsonResult({ amount: BigInt(1) } as unknown as JsonValue), isCode("INTERNAL"));
  assert.throws(() => normalizeJsonResult({ amount: Number.NaN }), isCode("INTERNAL"));
});

test("Zod validation exposes field paths and codes only", () => {
  const s = z.object({ amount: z.string().regex(/^[1-9][0-9]*$/) }).strict();
  assert.deepEqual(parseInput(s, { amount: "120" }), { amount: "120" });
  assert.throws(() => parseInput(s, { amount: "SECRET_STRING" }), (error: unknown) => {
    assert.ok(error instanceof ServiceError);
    assert.equal(error.status, 422);
    assert.equal(error.issues?.[0].path, "amount");
    assert.doesNotMatch(JSON.stringify(error), /SECRET_STRING/);
    return true;
  });
});

test("bounded JSON parser rejects bad JSON, wrong type and oversized bodies", async () => {
  const make = (body: string, type = "application/json") => new Request("http://localhost:3000/api/admin/test", { method: "POST", headers: { "content-type": type }, body });
  assert.deepEqual(await readJsonBody(make('{"a":1}')), { a: 1 });
  await assert.rejects(readJsonBody(make("{")), isCode("BAD_REQUEST"));
  await assert.rejects(readJsonBody(make("abc", "text/plain")), isCode("UNSUPPORTED_MEDIA_TYPE"));
  await assert.rejects(readJsonBody(make('"0123456789"'), 8), isCode("PAYLOAD_TOO_LARGE"));
});

test("unsafe cookie-authenticated requests require the configured Origin", () => {
  const url = "http://localhost:3000";
  const request = (origin?: string) => new Request(url, { method: "POST", headers: origin ? { origin } : {} });
  assertAdminRequestOrigin(request(url), url);
  assert.throws(() => assertAdminRequestOrigin(request("https://evil.example"), url), isCode("FORBIDDEN"));
  assert.throws(() => assertAdminRequestOrigin(request(), url), isCode("FORBIDDEN"));
  assertAdminRequestOrigin(new Request(url), url);
});

test("API responses use generated request IDs, no-store and safe errors", async () => {
  const req = new Request("http://localhost:3000/api/admin/test", { headers: { "x-request-id": "attacker-controlled" } });
  const result = await runAdminApi(req, async ctx => ({ data: { id: ctx.requestId } }));
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("cache-control"), "no-store");
  const body = await result.json();
  assert.equal(body.requestId, result.headers.get("x-request-id"));
  assert.notEqual(body.requestId, "attacker-controlled");
  const failed = await runAdminApi(req, async () => { throw { code: "23505", detail: "SECRET_DATA" }; });
  assert.equal(failed.status, 409);
  assert.doesNotMatch(await failed.text(), /SECRET_DATA/);
});
