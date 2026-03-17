const {
  apiRequest,
  clearMessage,
  getSession,
  goToHome,
  setButtonState,
  showMessage,
} = window.BankApp;

const forgotForm = document.getElementById("forgotPasswordForm");
const forgotMessage = document.getElementById("forgotMessage");
const forgotButton = document.getElementById("forgotButton");

document.addEventListener("DOMContentLoaded", async () => {
  const session = await getSession();

  if (session.loggedIn) {
    goToHome(session.user);
  }
});

forgotForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage(forgotMessage);

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("newPassword").value;
  const confirmPassword = document.getElementById("confirmPassword").value;

  if (password !== confirmPassword) {
    showMessage(forgotMessage, "New password and confirm password must match.", "error");
    return;
  }

  setButtonState(forgotButton, "Updating password...", true);

  try {
    const result = await apiRequest("/forgot-password", {
      method: "POST",
      body: { email, password },
    });

    showMessage(forgotMessage, result.message, "success");
    forgotForm.reset();

    setTimeout(() => {
      window.location.href = "/login";
    }, 900);
  } catch (error) {
    showMessage(forgotMessage, error.message, "error");
  } finally {
    setButtonState(forgotButton, "", false);
  }
});
