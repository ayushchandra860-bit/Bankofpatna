const {
  apiRequest,
  clearMessage,
  downloadCsv,
  escapeHtml,
  formatCurrency,
  formatDate,
  getSession,
  logout,
  showMessage,
} = window.BankApp;

const adminMessage = document.getElementById("adminMessage");
const usersTableBody = document.getElementById("usersTableBody");
const transactionsTableBody = document.getElementById("transactionsTableBody");
const userSearch = document.getElementById("userSearch");
const transactionSearch = document.getElementById("transactionSearch");

const state = {
  users: [],
  transactions: [],
};

function updateSummary(summary) {
  document.getElementById("totalUsers").textContent = summary.totalUsers;
  document.getElementById("totalBalance").textContent = formatCurrency(summary.totalBalance);
  document.getElementById("totalTransactions").textContent = summary.totalTransactions;
  document.getElementById("totalDeposits").textContent = formatCurrency(summary.totalDeposits);
  document.getElementById("totalWithdrawals").textContent = formatCurrency(summary.totalWithdrawals);
  document.getElementById("totalUpiTransfers").textContent = formatCurrency(summary.totalUpiTransfers);
  document.getElementById("totalBankTransfers").textContent = formatCurrency(summary.totalBankTransfers);
  document.getElementById("totalAdmins").textContent = summary.totalAdmins;
}

function getFilteredUsers() {
  const searchTerm = userSearch.value.trim().toLowerCase();

  return state.users.filter((user) => {
    const haystack = [user.name, user.email, user.accountNumber, user.upiId].join(" ").toLowerCase();
    return !searchTerm || haystack.includes(searchTerm);
  });
}

function getFilteredTransactions() {
  const searchTerm = transactionSearch.value.trim().toLowerCase();

  return state.transactions.filter((transaction) => {
    const haystack = [
      transaction.name,
      transaction.email,
      transaction.type,
      transaction.note,
      transaction.counterparty,
      transaction.referenceNo,
    ]
      .join(" ")
      .toLowerCase();

    return !searchTerm || haystack.includes(searchTerm);
  });
}

function renderUsers() {
  const users = getFilteredUsers();

  if (!users.length) {
    usersTableBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="6">No users match the current search.</td>
      </tr>
    `;
    return;
  }

  usersTableBody.innerHTML = users
    .map((user) => `
      <tr>
        <td>${escapeHtml(user.name)}</td>
        <td>${escapeHtml(user.email)}</td>
        <td>${escapeHtml(user.accountNumber)}</td>
        <td>${escapeHtml(user.upiId)}</td>
        <td>${escapeHtml(user.role)}</td>
        <td>${formatCurrency(user.balance)}</td>
      </tr>
    `)
    .join("");
}

function renderTransactions() {
  const transactions = getFilteredTransactions();

  if (!transactions.length) {
    transactionsTableBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="8">No transactions match the current search.</td>
      </tr>
    `;
    return;
  }

  transactionsTableBody.innerHTML = transactions
    .map((transaction) => `
      <tr>
        <td>${escapeHtml(transaction.name || "-")}</td>
        <td>${escapeHtml(transaction.email || "-")}</td>
        <td>${escapeHtml(transaction.type)}</td>
        <td>${escapeHtml(transaction.counterparty || "-")}</td>
        <td>${formatCurrency(transaction.amount)}</td>
        <td>${formatCurrency(transaction.balanceAfter)}</td>
        <td>${escapeHtml(transaction.referenceNo)}</td>
        <td>${formatDate(transaction.date)}</td>
      </tr>
    `)
    .join("");
}

function exportAdminTransactions() {
  const rows = [
    ["User", "Email", "Type", "Counterparty", "Amount", "Balance After", "Reference", "Date"],
    ...getFilteredTransactions().map((transaction) => [
      transaction.name,
      transaction.email,
      transaction.type,
      transaction.counterparty || "",
      transaction.amount,
      transaction.balanceAfter,
      transaction.referenceNo,
      formatDate(transaction.date),
    ]),
  ];

  downloadCsv("bank-of-patna-admin-transactions.csv", rows);
}

async function loadAdminPanel() {
  clearMessage(adminMessage);

  try {
    const session = await getSession();

    if (!session.loggedIn) {
      window.location.href = "/login";
      return;
    }

    if (session.user.role !== "admin") {
      window.location.href = "/dashboard";
      return;
    }

    document.getElementById("adminWelcome").textContent = `Logged in as ${session.user.name}. Monitor users and bank activity below.`;

    const [summary, usersData, transactionsData] = await Promise.all([
      apiRequest("/admin/summary"),
      apiRequest("/admin/users"),
      apiRequest("/admin/transactions"),
    ]);

    state.users = usersData.users;
    state.transactions = transactionsData.transactions;
    updateSummary(summary);
    renderUsers();
    renderTransactions();
  } catch (error) {
    showMessage(adminMessage, error.message, "error");
  }
}

document.addEventListener("DOMContentLoaded", loadAdminPanel);

document.getElementById("logoutButton").addEventListener("click", async () => {
  await logout();
});

document.getElementById("exportAdminButton").addEventListener("click", exportAdminTransactions);
userSearch.addEventListener("input", renderUsers);
transactionSearch.addEventListener("input", renderTransactions);
