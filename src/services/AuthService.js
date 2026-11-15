/*
 * Authentication rules: registration, login, account lockout.
 * Knows nothing about HTTP or sessions (the routes handle those).
 * Written with Claude assistance; reviewed by me.
 */

const bcrypt = require("bcryptjs");
const users = require("../repositories/userRepository");
const config = require("../config");
const { EVENTS, emit } = require("../events/eventBus");

// An error that carries the HTTP status the route should answer with.
class AuthError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

// Used when the username doesn't exist, so the response time is similar
// to a real password check and doesn't reveal which usernames exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", config.BCRYPT_ROUNDS);

async function register(username, password) {
  if (typeof username !== "string" || !USERNAME_PATTERN.test(username)) {
    throw new AuthError(
      "Codename must be 3-20 characters: letters, numbers or underscore.",
      400
    );
  }
  // bcrypt only uses the first 72 bytes, so we cap the length.
  if (typeof password !== "string" || password.length < 8 || password.length > 72) {
    throw new AuthError("Password must be 8-72 characters.", 400);
  }
  if (users.findByUsername(username)) {
    throw new AuthError("That codename is already taken.", 409);
  }

  const hash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);

  let user;
  try {
    user = users.create(username, hash);
  } catch (err) {
    // Two people registering the same name at the same moment.
    if (err.code === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new AuthError("That codename is already taken.", 409);
    }
    throw err;
  }

  emit(EVENTS.USER_REGISTERED, { userId: user.id });
  return user;
}

async function login(username, password) {
  const user =
    typeof username === "string" ? users.findByUsername(username) : null;

  // 1. Is the account currently locked?
  if (user && user.locked_until && user.locked_until > Date.now()) {
    const minutes = Math.ceil((user.locked_until - Date.now()) / 60000);
    emit(EVENTS.LOGIN_FAILED, { userId: user.id, reason: "locked" });
    throw new AuthError(
      `Account locked after too many failed attempts. Try again in ${minutes} minute(s).`,
      423
    );
  }

  // 2. Check the password (against a dummy hash if the user doesn't exist).
  const hash = user ? user.password_hash : DUMMY_HASH;
  const passwordOk =
    typeof password === "string" && (await bcrypt.compare(password, hash));

  // 3. Failure: count it, and lock the account if the limit is reached.
  if (!user || !passwordOk) {
    if (user) {
      const attempts = user.failed_attempts + 1;
      if (attempts >= config.MAX_FAILED_LOGINS) {
        users.lock(user.id, Date.now() + config.ACCOUNT_LOCKOUT_MS);
        emit(EVENTS.ACCOUNT_LOCKED, { userId: user.id });
      } else {
        users.setFailedAttempts(user.id, attempts);
      }
    }
    emit(EVENTS.LOGIN_FAILED, {
      userId: user ? user.id : null,
      reason: "bad_credentials"
    });
    throw new AuthError("Invalid codename or password.", 401);
  }

  // 4. Success: clear the failure counter.
  users.resetFailures(user.id);
  emit(EVENTS.LOGIN_SUCCEEDED, { userId: user.id });
  return { id: user.id, username: user.username };
}

function recordLogout(userId) {
  emit(EVENTS.LOGOUT, { userId });
}

module.exports = { register, login, recordLogout, AuthError };