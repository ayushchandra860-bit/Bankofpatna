const {
  apiRequest,
  clearMessage,
  downloadCsv,
  escapeHtml,
  formatCurrency,
  formatDate,
  getSession,
  logout,
  setButtonState,
  showMessage,
} = window.BankApp;

const dashboardMessage = document.getElementById("dashboardMessage");
const logoutButton = document.getElementById("logoutButton");
const statementButton = document.getElementById("statementButton");
const exportFilteredButton = document.getElementById("exportFilteredButton");
const resetFiltersButton = document.getElementById("resetFiltersButton");
const transactionSearch = document.getElementById("transactionSearch");
const transactionTypeFilter = document.getElementById("transactionTypeFilter");
const historyTableBody = document.getElementById("historyTableBody");

const state = {
  balance: null,
  summary: null,
  transactions: [],
};

function updateTodayChip() {
  document.getElementById("todayChip").textContent = new Date().toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function updateBalanceView(balanceData) {
  state.balance = balanceData;
  document.getElementById("bankName").textContent = balanceData.bank.name;
  document.getElementById("welcomeText").textContent = `Welcome back, ${balanceData.user.name}. Manage your banking activities smoothly.`;
  document.getElementById("balanceAmount").textContent = formatCurrency(balanceData.balance);
  document.getElementById("accountNumber").textContent = balanceData.user.accountNumber;
  document.getElementById("ifscCode").textContent = balanceData.user.ifscCode;
  document.getElementById("upiIdText").textContent = balanceData.user.upiId;
  document.getElementById("accountName").textContent = balanceData.user.name;
  document.getElementById("accountEmail").textContent = balanceData.user.email;
  document.getElementById("branchName").textContent = balanceData.bank.branch;
  document.getElementById("supportEmail").textContent = balanceData.bank.supportEmail;
}

function updateSummaryView(summary) {
  state.summary = summary;
  document.getElementById("totalCredits").textContent = formatCurrency(summary.totalCredits);
  document.getElementById("totalDebits").textContent = formatCurrency(summary.totalDebits);
  document.getElementById("transactionCount").textContent = summary.totalTransactions;
  document.getElementById("receivedTransfers").textContent = formatCurrency(summary.totalTransferReceived);
  document.getElementById("totalDeposits").textContent = formatCurrency(summary.totalDeposits);
  document.getElementById("totalWithdrawals").textContent = formatCurrency(summary.totalWithdrawals);
  document.getElementById("totalUpiTransfers").textContent = formatCurrency(summary.totalUpiTransfers);
  document.getElementById("totalTransferSent").textContent = formatCurrency(summary.totalTransferSent);
  document.getElementById("lastTransactionLabel").textContent = formatDate(summary.lastTransactionAt);
}

function getFilteredTransactions() {
  const searchTerm = transactionSearch.value.trim().toLowerCase();
  const type = transactionTypeFilter.value;

  return state.transactions.filter((transaction) => {
    const matchesType = type === "All" || transaction.type === type;
    const haystack = [
      transaction.type,
      transaction.note,
      transaction.counterparty,
      transaction.referenceNo,
    ]
      .join(" ")
      .toLowerCase();

    return matchesType && (!searchTerm || haystack.includes(searchTerm));
  });
}

function renderTransactions() {
  const transactions = getFilteredTransactions();

  if (!transactions.length) {
    historyTableBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="7">No transactions match the current filters.</td>
      </tr>
    `;
    return;
  }

  historyTableBody.innerHTML = transactions
    .map((transaction) => {
      const amountClass = transaction.type === "Deposit" || transaction.type === "Transfer Credit"
        ? "credit"
        : "debit";

      return `
        <tr>
          <td>${escapeHtml(transaction.type)}</td>
          <td>${escapeHtml(transaction.note)}</td>
          <td>${escapeHtml(transaction.counterparty || "-")}</td>
          <td class="${amountClass}">${formatCurrency(transaction.amount)}</td>
          <td>${formatCurrency(transaction.balanceAfter)}</td>
          <td>${escapeHtml(transaction.referenceNo)}</td>
          <td>${formatDate(transaction.date)}</td>
        </tr>
      `;
    })
    .join("");
}

function exportTransactions(filename, transactions) {
  const rows = [
    ["Type", "Remark", "Counterparty", "Amount", "Balance After", "Reference", "Date"],
    ...transactions.map((transaction) => [
      transaction.type,
      transaction.note,
      transaction.counterparty || "",
      transaction.amount,
      transaction.balanceAfter,
      transaction.referenceNo,
      formatDate(transaction.date),
    ]),
  ];

  downloadCsv(filename, rows);
}

async function refreshDashboard() {
  const [balance, summary, transactions] = await Promise.all([
    apiRequest("/balance"),
    apiRequest("/summary"),
    apiRequest("/transactions"),
  ]);

  state.transactions = transactions.transactions;
  updateBalanceView(balance);
  updateSummaryView(summary);
  renderTransactions();
}

async function loadDashboard() {
  clearMessage(dashboardMessage);
  updateTodayChip();
  setInterval(updateTodayChip, 30000);

  try {
    const session = await getSession();

    if (!session.loggedIn) {
      window.location.href = "/login";
      return;
    }

    if (session.user.role === "admin") {
      window.location.href = "/admin";
      return;
    }

    await refreshDashboard();
  } catch (error) {
    showMessage(dashboardMessage, error.message, "error");
  }
}

async function submitMoneyForm(form, button, endpoint) {
  clearMessage(dashboardMessage);
  setButtonState(button, "Processing...", true);

  const body = {};

  form.querySelectorAll("input[name]").forEach((input) => {
    body[input.name] = input.value.trim();
  });

  try {
    const result = await apiRequest(endpoint, {
      method: "POST",
      body,
    });

    state.transactions = result.transactions;
    updateBalanceView(result.balance);
    updateSummaryView(result.summary);
    renderTransactions();
    form.reset();
    showMessage(dashboardMessage, result.message, "success");
  } catch (error) {
    showMessage(dashboardMessage, error.message, "error");
  } finally {
    setButtonState(button, "", false);
  }
}

document.addEventListener("DOMContentLoaded", loadDashboard);

document.getElementById("depositForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  await submitMoneyForm(
    document.getElementById("depositForm"),
    document.getElementById("depositButton"),
    "/deposit"
  );
});

document.getElementById("withdrawForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  await submitMoneyForm(
    document.getElementById("withdrawForm"),
    document.getElementById("withdrawButton"),
    "/withdraw"
  );
});

document.getElementById("transferForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  await submitMoneyForm(
    document.getElementById("transferForm"),
    document.getElementById("transferButton"),
    "/transfer"
  );
});

document.getElementById("upiForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  await submitMoneyForm(
    document.getElementById("upiForm"),
    document.getElementById("upiButton"),
    "/upi"
  );
});

logoutButton.addEventListener("click", async () => {
  await logout();
});

statementButton.addEventListener("click", () => {
  exportTransactions("bank-of-patna-statement.csv", state.transactions);
});

exportFilteredButton.addEventListener("click", () => {
  exportTransactions("bank-of-patna-filtered-statement.csv", getFilteredTransactions());
});

resetFiltersButton.addEventListener("click", () => {
  transactionSearch.value = "";
  transactionTypeFilter.value = "All";
  renderTransactions();
});

transactionSearch.addEventListener("input", renderTransactions);
transactionTypeFilter.addEventListener("change", renderTransactions);
