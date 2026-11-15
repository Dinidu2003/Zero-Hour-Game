/*
 * Tests for registration, login and account lockout.
 * Uses an in-memory database and fast bcrypt, so it never touches real data.
 * Written with Claude assistance; reviewed by me.
 */

process.env.DB_PATH = ":memory:";
process.env.BCRYPT_ROUNDS = "4";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const authService = require("../src/services/AuthService");
const users = require("../src/repositories/userRepository");

const PASSWORD = "correct-horse-battery";

test("registration rejects a password that is too short", async () => {
  await assert.rejects(
    () => authService.register("shortpw", "abc"),
    (err) => err.status === 400
  );
});

test("registration rejects an invalid codename", async () => {
  await assert.rejects(
    () => authService.register("a b", PASSWORD),
    (err) => err.status === 400
  );
});

test("the database stores a bcrypt hash, never the password", async () => {
  await authService.register("hashcheck", PASSWORD);
  const row = users.findByUsername("hashcheck");
  assert.notEqual(row.password_hash, PASSWORD);
  assert.match(row.password_hash, /^\$2[aby]\$/);
});

test("codenames are unique regardless of letter case", async () => {
  await authService.register("CaseTest", PASSWORD);
  await assert.rejects(
    () => authService.register("casetest", PASSWORD),
    (err) => err.status === 409
  );
});

test("login succeeds with the right password", async () => {
  await authService.register("goodlogin", PASSWORD);
  const user = await authService.login("goodlogin", PASSWORD);
  assert.equal(user.username, "goodlogin");
});

test("wrong password and unknown user give the same error", async () => {
  await authService.register("samemsg", PASSWORD);

  const wrongPassword = await authService
    .login("samemsg", "wrong-password-1")
    .catch((e) => e);
  const unknownUser = await authService
    .login("nobodyhere", "wrong-password-1")
    .catch((e) => e);

  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownUser.status, 401);
  assert.equal(wrongPassword.message, unknownUser.message);
});

test("account locks after 5 failed logins, even for the right password", async () => {
  await authService.register("locktest", PASSWORD);

  for (let i = 0; i < 5; i++) {
    await assert.rejects(
      () => authService.login("locktest", "wrong-password-1"),
      (err) => err.status === 401
    );
  }

  await assert.rejects(
    () => authService.login("locktest", PASSWORD),
    (err) => err.status === 423
  );
});