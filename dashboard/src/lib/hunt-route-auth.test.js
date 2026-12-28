import test from "node:test";
import assert from "node:assert/strict";
import { assertAdminUser } from "./admin-authorization.js";

test("assertAdminUser rejects missing identity", () => {
  assert.throws(() => assertAdminUser(null), (error) => error.status === 403);
});

test("assertAdminUser rejects signed-in non-admin users", () => {
  assert.throws(
    () => assertAdminUser({ id: "user-1", role: "user" }),
    (error) => error.status === 403,
  );
});

test("assertAdminUser returns the verified admin user", () => {
  const admin = { id: "admin-1", role: "admin" };
  assert.equal(assertAdminUser(admin), admin);
});