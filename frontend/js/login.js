const {
  apiRequest,
  clearMessage,
  getSession,
  goToHome,
  setButtonState,
  showMessage,
} = window.BankApp;

const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const loginButton = document.getElementById("loginButton");

document.addEventListener("DOMContentLoaded", async () => {
  const session = await getSession();

  if (session.loggedIn) {
    goToHome(session.user);
  }
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage(loginMessage);

  const identifier = document.getElementById("identifier").value.trim();
  const password = document.getElementById("password").value;

  if (!identifier || !password) {
    showMessage(loginMessage, "Please enter your username/email and password.", "error");
    return;
  }

  setButtonState(loginButton, "Logging in...", true);

  try {
    const result = await apiRequest("/login", {
      method: "POST",
      body: { identifier, password },
    });

    showMessage(loginMessage, result.message, "success");
    setTimeout(() => {
      goToHome(result.user);
    }, 350);
  } catch (error) {
    showMessage(loginMessage, error.message, "error");
  } finally {
    setButtonState(loginButton, "", false);
  }
});
