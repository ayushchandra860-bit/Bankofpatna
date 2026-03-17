const express = require("express");
const path = require("path");
const {
  BANK_DETAILS,
  depositMoney,
  getAdminSummary,
  getAllTransactions,
  getAllUsers,
  getBalance,
  getTransactionsByUser,
  getUserById,
  getUserSummary,
  initializeDatabase,
  loginUser,
  registerUser,
  resetPassword,
  transferFunds,
  transferUpi,
  withdrawMoney,
} = require("./database");
const {
  SESSION_COOKIE,
  clearSessionCookie,
  createSession,
  deleteSession,
  getSession,
  sessionCookie,
} = require("./sessionStore");

const app = express();
const frontendDirectory = path.join(__dirname, "..", "frontend");
const port = Number(process.env.PORT) || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

function parseCookies(req) {
  const cookieHeader = req.headers.cookie || "";
  const cookies = {};

  cookieHeader.split(";").forEach((segment) => {
    const [rawKey, ...rawValue] = segment.trim().split("=");

    if (!rawKey) {
      return;
    }

    cookies[rawKey] = decodeURIComponent(rawValue.join("="));
  });

  return cookies;
}

app.use((req, _res, next) => {
  const cookies = parseCookies(req);
  const sessionId = cookies[SESSION_COOKIE];

  if (sessionId) {
    req.currentSession = getSession(sessionId);
  }

  next();
});

function requireAuth(req, res, next) {
  if (!req.currentSession) {
    return res.status(401).json({ error: "Please login to continue." });
  }

  next();
}

function requireAdmin(req, res, next) {
  if (!req.currentSession || req.currentSession.role !== "admin") {
    return res.status(403).json({ error: "Admin access only." });
  }

  next();
}

app.use(express.static(frontendDirectory));

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    bank: BANK_DETAILS.name,
    currency: BANK_DETAILS.currency,
  });
});

app.get("/session", (req, res) => {
  if (!req.currentSession) {
    return res.json({ loggedIn: false });
  }

  const user = getUserById(req.currentSession.userId);

  if (!user) {
    deleteSession(req.currentSession.sessionId);
    res.setHeader("Set-Cookie", clearSessionCookie());
    return res.json({ loggedIn: false });
  }

  res.json({
    loggedIn: true,
    bank: BANK_DETAILS,
    user,
  });
});

app.post("/register", (req, res) => {
  try {
    const user = registerUser(req.body);
    const sessionId = createSession(user);
    res.setHeader("Set-Cookie", sessionCookie(sessionId));
    res.status(201).json({
      message: "Registration successful.",
      user,
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/login", (req, res) => {
  try {
    const user = loginUser(req.body.identifier || req.body.email || req.body.name, req.body.password);
    const sessionId = createSession(user);
    res.setHeader("Set-Cookie", sessionCookie(sessionId));
    res.json({
      message: "Login successful.",
      user,
    });
  } catch (error) {
    res.status(401).json({ error: error.message });
  }
});

app.post("/forgot-password", (req, res) => {
  try {
    res.json(resetPassword(req.body.email, req.body.password));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/logout", (req, res) => {
  if (req.currentSession) {
    deleteSession(req.currentSession.sessionId);
  }

  res.setHeader("Set-Cookie", clearSessionCookie());
  res.json({ message: "Logged out successfully." });
});

app.get("/balance", requireAuth, (req, res) => {
  try {
    res.json(getBalance(req.currentSession.userId));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get("/summary", requireAuth, (req, res) => {
  try {
    res.json(getUserSummary(req.currentSession.userId));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/deposit", requireAuth, (req, res) => {
  try {
    res.json(depositMoney(req.currentSession.userId, req.body.amount, req.body.note));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/withdraw", requireAuth, (req, res) => {
  try {
    res.json(withdrawMoney(req.currentSession.userId, req.body.amount, req.body.note));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/upi", requireAuth, (req, res) => {
  try {
    res.json(transferUpi(req.currentSession.userId, req.body.amount, req.body.upiId, req.body.note));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/transfer", requireAuth, (req, res) => {
  try {
    res.json(
      transferFunds(
        req.currentSession.userId,
        req.body.recipient,
        req.body.amount,
        req.body.note
      )
    );
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get("/transactions", requireAuth, (req, res) => {
  try {
    res.json({
      transactions: getTransactionsByUser(req.currentSession.userId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get("/admin/summary", requireAdmin, (_req, res) => {
  res.json(getAdminSummary());
});

app.get("/admin/users", requireAdmin, (_req, res) => {
  res.json({
    users: getAllUsers(),
  });
});

app.get("/admin/transactions", requireAdmin, (_req, res) => {
  res.json({
    transactions: getAllTransactions(),
  });
});

app.get("/", (_req, res) => {
  res.redirect("/login");
});

app.get("/login", (_req, res) => {
  res.sendFile(path.join(frontendDirectory, "login.html"));
});

app.get("/register", (_req, res) => {
  res.sendFile(path.join(frontendDirectory, "register.html"));
});

app.get("/forgot-password", (_req, res) => {
  res.sendFile(path.join(frontendDirectory, "forgot-password.html"));
});

app.get("/dashboard", (_req, res) => {
  res.sendFile(path.join(frontendDirectory, "dashboard.html"));
});

app.get("/admin", (_req, res) => {
  res.sendFile(path.join(frontendDirectory, "admin.html"));
});

app.use((req, res) => {
  res.status(404).send("Page not found.");
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Internal server error." });
});

function startServer() {
  initializeDatabase();

  app.listen(port, () => {
    console.log(`${BANK_DETAILS.name} server running on http://localhost:${port}`);
  });
}

module.exports = {
  app,
  startServer,
};
