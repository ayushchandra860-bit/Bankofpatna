const crypto = require("crypto");

const SESSION_COOKIE = "bankOfPatnaSession";
const SESSION_AGE_SECONDS = 60 * 60 * 8;
const sessions = new Map();

function createSession(user) {
  const sessionId = crypto.randomUUID();

  sessions.set(sessionId, {
    sessionId,
    userId: user.id,
    role: user.role,
    name: user.name,
    createdAt: Date.now(),
  });

  return sessionId;
}

function getSession(sessionId) {
  return sessions.get(sessionId) || null;
}

function deleteSession(sessionId) {
  sessions.delete(sessionId);
}

function buildCookie(value, maxAge) {
  const parts = [
    `${SESSION_COOKIE}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];

  if (process.env.NODE_ENV === "production") {
    parts.push("Secure");
  }

  return parts.join("; ");
}

function sessionCookie(sessionId) {
  return buildCookie(sessionId, SESSION_AGE_SECONDS);
}

function clearSessionCookie() {
  return buildCookie("", 0);
}

module.exports = {
  SESSION_COOKIE,
  clearSessionCookie,
  createSession,
  deleteSession,
  getSession,
  sessionCookie,
};
