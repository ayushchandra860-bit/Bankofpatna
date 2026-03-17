const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");

const BANK_DETAILS = Object.freeze({
  name: "Bank Of Patna",
  currency: "INR",
  currencySymbol: "Rs.",
  branch: "Patna Main Branch",
  ifscCode: "BOPA0001024",
  upiHandle: "bankofpatna",
  supportEmail: "support@bankofpatna.in",
});

const ADMIN_ACCOUNT = Object.freeze({
  name: "admin",
  email: "admin@bankofpatna.in",
  password: "Admin@123",
});

const dataDirectory = path.join(__dirname, "..", "data");
const databasePath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(dataDirectory, "bank-of-patna.sqlite");

const schema = `
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    balance REAL NOT NULL DEFAULT 0,
    role TEXT NOT NULL DEFAULT 'user',
    account_number TEXT NOT NULL UNIQUE,
    ifsc_code TEXT NOT NULL,
    upi_id TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    amount REAL NOT NULL,
    note TEXT,
    balance_after REAL NOT NULL,
    counterparty TEXT,
    reference_no TEXT NOT NULL,
    date TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  );
`;

let database = null;

function getDatabase() {
  if (database) {
    return database;
  }

  if (!fs.existsSync(dataDirectory)) {
    fs.mkdirSync(dataDirectory, { recursive: true });
  }

  database = new DatabaseSync(databasePath);
  database.exec(schema);
  return database;
}

function initializeDatabase() {
  const db = getDatabase();
  seedAdminUser(db);
}

function now() {
  return new Date().toISOString();
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function normalizeUsername(name) {
  return String(name || "").trim();
}

function normalizeIdentifier(identifier) {
  return String(identifier || "").trim().toLowerCase();
}

function normalizeText(value, fallback) {
  const safeValue = String(value || "").trim();

  if (!safeValue) {
    return fallback;
  }

  return safeValue.slice(0, 160);
}

function validateUsername(name) {
  const safeName = normalizeUsername(name);

  if (!/^[a-zA-Z0-9_]{3,20}$/.test(safeName)) {
    throw new Error("Username must be 3 to 20 characters and use only letters, numbers, or underscore.");
  }

  return safeName;
}

function validateEmail(email) {
  const safeEmail = normalizeEmail(email);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeEmail)) {
    throw new Error("Enter a valid email address.");
  }

  return safeEmail;
}

function validatePassword(password) {
  const safePassword = String(password || "");

  if (safePassword.length < 6) {
    throw new Error("Password must be at least 6 characters long.");
  }

  return safePassword;
}

function validateAmount(amount) {
  const safeAmount = Number(amount);

  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new Error("Enter a valid amount greater than zero.");
  }

  return Number(safeAmount.toFixed(2));
}

function validateUpiId(upiId) {
  const safeUpiId = String(upiId || "").trim().toLowerCase();

  if (!/^[a-z0-9._-]{2,}@[a-z0-9.-]{2,}$/.test(safeUpiId)) {
    throw new Error("Enter a valid UPI ID like name@upi.");
  }

  return safeUpiId;
}

function generateReference(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomInt(1000, 9999)}`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, originalHash] = String(storedHash || "").split(":");

  if (!salt || !originalHash) {
    return false;
  }

  const testHash = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(testHash, "hex"), Buffer.from(originalHash, "hex"));
}

function generateAccountNumber() {
  return `1024${crypto.randomInt(10000000, 99999999)}`;
}

function generateUniqueAccountNumber(db) {
  let accountNumber = generateAccountNumber();
  const statement = db.prepare("SELECT id FROM users WHERE account_number = ?");

  while (statement.get(accountNumber)) {
    accountNumber = generateAccountNumber();
  }

  return accountNumber;
}

function generateUniqueUpiId(db, username) {
  const base = String(username || "user").toLowerCase().replace(/[^a-z0-9]/g, "") || "user";
  let upiId = `${base}@${BANK_DETAILS.upiHandle}`;
  let suffix = 1;
  const statement = db.prepare("SELECT id FROM users WHERE upi_id = ?");

  while (statement.get(upiId)) {
    suffix += 1;
    upiId = `${base}${suffix}@${BANK_DETAILS.upiHandle}`;
  }

  return upiId;
}

function mapUser(row) {
  if (!row) {
    return null;
  }

  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    balance: Number(row.balance || 0),
    role: row.role,
    accountNumber: row.account_number,
    ifscCode: row.ifsc_code,
    upiId: row.upi_id,
    createdAt: row.created_at,
  };
}

function mapTransaction(row) {
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    name: row.name,
    email: row.email,
    type: row.type,
    amount: Number(row.amount || 0),
    note: row.note || "",
    balanceAfter: Number(row.balance_after || 0),
    counterparty: row.counterparty || "",
    referenceNo: row.reference_no,
    date: row.date,
  };
}

function getUserById(userId) {
  const db = getDatabase();
  const row = db.prepare(`
    SELECT id, name, email, balance, role, account_number, ifsc_code, upi_id, created_at
    FROM users
    WHERE id = ?
  `).get(userId);

  return mapUser(row);
}

function getUserForAuth(identifier) {
  const db = getDatabase();
  const safeIdentifier = normalizeIdentifier(identifier);

  if (!safeIdentifier) {
    throw new Error("Enter your username or email.");
  }

  return db.prepare(`
    SELECT id, name, email, password, balance, role, account_number, ifsc_code, upi_id, created_at
    FROM users
    WHERE LOWER(name) = ? OR email = ?
  `).get(safeIdentifier, safeIdentifier);
}

function getUserByAccountOrIdentity(identifier) {
  const db = getDatabase();
  const safeIdentifier = normalizeIdentifier(identifier);

  if (!safeIdentifier) {
    throw new Error("Enter recipient username, email, or account number.");
  }

  return db.prepare(`
    SELECT id, name, email, balance, role, account_number, ifsc_code, upi_id, created_at
    FROM users
    WHERE LOWER(name) = ? OR email = ? OR account_number = ?
  `).get(safeIdentifier, safeIdentifier, String(identifier || "").trim());
}

function seedAdminUser(db) {
  const existingAdmin = db.prepare("SELECT id FROM users WHERE email = ?").get(ADMIN_ACCOUNT.email);

  if (existingAdmin) {
    return;
  }

  db.prepare(`
    INSERT INTO users (
      name, email, password, balance, role, account_number, ifsc_code, upi_id, created_at
    ) VALUES (?, ?, ?, ?, 'admin', ?, ?, ?, ?)
  `).run(
    ADMIN_ACCOUNT.name,
    ADMIN_ACCOUNT.email,
    hashPassword(ADMIN_ACCOUNT.password),
    500000,
    "102400000001",
    BANK_DETAILS.ifscCode,
    `admin@${BANK_DETAILS.upiHandle}`,
    now()
  );
}

function registerUser({ name, email, password }) {
  const db = getDatabase();
  const safeName = validateUsername(name);
  const safeEmail = validateEmail(email);
  const safePassword = validatePassword(password);
  const existingUser = db.prepare(`
    SELECT id
    FROM users
    WHERE LOWER(name) = LOWER(?) OR email = ?
  `).get(safeName, safeEmail);

  if (existingUser) {
    throw new Error("A user already exists with this username or email.");
  }

  const result = db.prepare(`
    INSERT INTO users (
      name, email, password, balance, role, account_number, ifsc_code, upi_id, created_at
    ) VALUES (?, ?, ?, 0, 'user', ?, ?, ?, ?)
  `).run(
    safeName,
    safeEmail,
    hashPassword(safePassword),
    generateUniqueAccountNumber(db),
    BANK_DETAILS.ifscCode,
    generateUniqueUpiId(db, safeName),
    now()
  );

  return getUserById(Number(result.lastInsertRowid));
}

function loginUser(identifier, password) {
  const safePassword = String(password || "");
  const user = getUserForAuth(identifier);

  if (!user || !verifyPassword(safePassword, user.password)) {
    throw new Error("Invalid username/email or password.");
  }

  return mapUser(user);
}

function resetPassword(email, newPassword) {
  const db = getDatabase();
  const safeEmail = validateEmail(email);
  const safePassword = validatePassword(newPassword);
  const user = db.prepare("SELECT id FROM users WHERE email = ?").get(safeEmail);

  if (!user) {
    throw new Error("No user found with this email address.");
  }

  db.prepare("UPDATE users SET password = ? WHERE id = ?").run(hashPassword(safePassword), user.id);
  return { message: "Password updated successfully. Please login with your new password." };
}

function getBalance(userId) {
  const user = getUserById(userId);

  if (!user) {
    throw new Error("User account not found.");
  }

  return {
    bank: BANK_DETAILS,
    user,
    balance: user.balance,
  };
}

function getTransactionsByUser(userId) {
  const db = getDatabase();
  const rows = db.prepare(`
    SELECT id, user_id, type, amount, note, balance_after, counterparty, reference_no, date
    FROM transactions
    WHERE user_id = ?
    ORDER BY id DESC
  `).all(userId);

  return rows.map(mapTransaction);
}

function getUserSummary(userId) {
  const db = getDatabase();
  const summary = db.prepare(`
    SELECT
      COUNT(*) AS total_transactions,
      COALESCE(SUM(CASE WHEN type IN ('Deposit', 'Transfer Credit') THEN amount ELSE 0 END), 0) AS total_credits,
      COALESCE(SUM(CASE WHEN type IN ('Withdraw', 'UPI Transfer', 'Bank Transfer') THEN amount ELSE 0 END), 0) AS total_debits,
      COALESCE(SUM(CASE WHEN type = 'Deposit' THEN amount ELSE 0 END), 0) AS total_deposits,
      COALESCE(SUM(CASE WHEN type = 'Withdraw' THEN amount ELSE 0 END), 0) AS total_withdrawals,
      COALESCE(SUM(CASE WHEN type = 'UPI Transfer' THEN amount ELSE 0 END), 0) AS total_upi,
      COALESCE(SUM(CASE WHEN type = 'Bank Transfer' THEN amount ELSE 0 END), 0) AS total_sent,
      COALESCE(SUM(CASE WHEN type = 'Transfer Credit' THEN amount ELSE 0 END), 0) AS total_received,
      MAX(date) AS last_transaction_at
    FROM transactions
    WHERE user_id = ?
  `).get(userId);

  return {
    totalTransactions: Number(summary.total_transactions || 0),
    totalCredits: Number(summary.total_credits || 0),
    totalDebits: Number(summary.total_debits || 0),
    totalDeposits: Number(summary.total_deposits || 0),
    totalWithdrawals: Number(summary.total_withdrawals || 0),
    totalUpiTransfers: Number(summary.total_upi || 0),
    totalTransferSent: Number(summary.total_sent || 0),
    totalTransferReceived: Number(summary.total_received || 0),
    lastTransactionAt: summary.last_transaction_at || null,
  };
}

function createSingleTransaction(userId, type, amount, note, isCredit, counterparty = "") {
  const db = getDatabase();
  const safeAmount = validateAmount(amount);
  const safeNote = normalizeText(note, `${type} transaction`);
  const referenceNo = generateReference("TXN");

  db.exec("BEGIN");

  try {
    const user = db.prepare("SELECT id, balance FROM users WHERE id = ?").get(userId);

    if (!user) {
      throw new Error("User account not found.");
    }

    const currentBalance = Number(user.balance || 0);
    const updatedBalance = isCredit ? currentBalance + safeAmount : currentBalance - safeAmount;

    if (!isCredit && safeAmount > currentBalance) {
      throw new Error("Insufficient balance for this transaction.");
    }

    const roundedBalance = Number(updatedBalance.toFixed(2));

    db.prepare("UPDATE users SET balance = ? WHERE id = ?").run(roundedBalance, userId);
    db.prepare(`
      INSERT INTO transactions (user_id, type, amount, note, balance_after, counterparty, reference_no, date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, type, safeAmount, safeNote, roundedBalance, counterparty, referenceNo, now());

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  return {
    message: `${type} successful.`,
    balance: getBalance(userId),
    summary: getUserSummary(userId),
    transactions: getTransactionsByUser(userId),
  };
}

function depositMoney(userId, amount, note) {
  return createSingleTransaction(userId, "Deposit", amount, note, true);
}

function withdrawMoney(userId, amount, note) {
  return createSingleTransaction(userId, "Withdraw", amount, note, false);
}

function transferUpi(userId, amount, upiId, note) {
  const safeUpiId = validateUpiId(upiId);
  const safeNote = normalizeText(note, `UPI payment sent to ${safeUpiId}`);
  return createSingleTransaction(userId, "UPI Transfer", amount, safeNote, false, safeUpiId);
}

function transferFunds(userId, recipientIdentifier, amount, note) {
  const db = getDatabase();
  const safeAmount = validateAmount(amount);
  const safeNote = normalizeText(note, "Bank transfer");
  const sender = db.prepare(`
    SELECT id, name, email, balance, account_number
    FROM users
    WHERE id = ?
  `).get(userId);
  const recipient = getUserByAccountOrIdentity(recipientIdentifier);

  if (!sender) {
    throw new Error("Sender account not found.");
  }

  if (!recipient) {
    throw new Error("Recipient user was not found.");
  }

  if (recipient.id === sender.id) {
    throw new Error("You cannot transfer money to your own account.");
  }

  if (safeAmount > Number(sender.balance || 0)) {
    throw new Error("Insufficient balance for this transfer.");
  }

  const senderReference = generateReference("TRF");
  const receiverReference = generateReference("RCV");
  const senderBalance = Number((Number(sender.balance) - safeAmount).toFixed(2));
  const receiverBalance = Number((Number(recipient.balance || 0) + safeAmount).toFixed(2));
  const counterpartySender = `${recipient.name} (${recipient.accountNumber})`;
  const counterpartyReceiver = `${sender.name} (${sender.account_number})`;
  const timestamp = now();

  db.exec("BEGIN");

  try {
    db.prepare("UPDATE users SET balance = ? WHERE id = ?").run(senderBalance, sender.id);
    db.prepare("UPDATE users SET balance = ? WHERE id = ?").run(receiverBalance, recipient.id);

    db.prepare(`
      INSERT INTO transactions (user_id, type, amount, note, balance_after, counterparty, reference_no, date)
      VALUES (?, 'Bank Transfer', ?, ?, ?, ?, ?, ?)
    `).run(sender.id, safeAmount, safeNote, senderBalance, counterpartySender, senderReference, timestamp);

    db.prepare(`
      INSERT INTO transactions (user_id, type, amount, note, balance_after, counterparty, reference_no, date)
      VALUES (?, 'Transfer Credit', ?, ?, ?, ?, ?, ?)
    `).run(recipient.id, safeAmount, `Received: ${safeNote}`, receiverBalance, counterpartyReceiver, receiverReference, timestamp);

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  return {
    message: "Bank transfer completed successfully.",
    balance: getBalance(userId),
    summary: getUserSummary(userId),
    transactions: getTransactionsByUser(userId),
  };
}

function getAllUsers() {
  const db = getDatabase();
  const rows = db.prepare(`
    SELECT id, name, email, balance, role, account_number, ifsc_code, upi_id, created_at
    FROM users
    ORDER BY id DESC
  `).all();

  return rows.map(mapUser);
}

function getAllTransactions() {
  const db = getDatabase();
  const rows = db.prepare(`
    SELECT
      transactions.id,
      transactions.user_id,
      users.name,
      users.email,
      transactions.type,
      transactions.amount,
      transactions.note,
      transactions.balance_after,
      transactions.counterparty,
      transactions.reference_no,
      transactions.date
    FROM transactions
    INNER JOIN users ON users.id = transactions.user_id
    ORDER BY transactions.id DESC
  `).all();

  return rows.map(mapTransaction);
}

function getAdminSummary() {
  const db = getDatabase();
  const users = db.prepare(`
    SELECT
      COUNT(*) AS total_users,
      COALESCE(SUM(balance), 0) AS total_balance,
      COALESCE(SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END), 0) AS total_admins
    FROM users
  `).get();
  const transactions = db.prepare(`
    SELECT
      COUNT(*) AS total_transactions,
      COALESCE(SUM(CASE WHEN type = 'Deposit' THEN amount ELSE 0 END), 0) AS total_deposits,
      COALESCE(SUM(CASE WHEN type = 'Withdraw' THEN amount ELSE 0 END), 0) AS total_withdrawals,
      COALESCE(SUM(CASE WHEN type = 'UPI Transfer' THEN amount ELSE 0 END), 0) AS total_upi,
      COALESCE(SUM(CASE WHEN type = 'Bank Transfer' THEN amount ELSE 0 END), 0) AS total_transfers
    FROM transactions
  `).get();

  return {
    totalUsers: Number(users.total_users || 0),
    totalAdmins: Number(users.total_admins || 0),
    totalBalance: Number(users.total_balance || 0),
    totalTransactions: Number(transactions.total_transactions || 0),
    totalDeposits: Number(transactions.total_deposits || 0),
    totalWithdrawals: Number(transactions.total_withdrawals || 0),
    totalUpiTransfers: Number(transactions.total_upi || 0),
    totalBankTransfers: Number(transactions.total_transfers || 0),
  };
}

module.exports = {
  ADMIN_ACCOUNT,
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
};
