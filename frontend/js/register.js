const {
  apiRequest,
  clearMessage,
  getSession,
  goToHome,
  setButtonState,
  showMessage,
} = window.BankApp;

const registerForm = document.getElementById("registerForm");
const registerMessage = document.getElementById("registerMessage");
const registerButton = document.getElementById("registerButton");

document.addEventListener("DOMContentLoaded", async () => {
  const session = await getSession();

  if (session.loggedIn) {
    goToHome(session.user);
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage(registerMessage);

  const name = document.getElementById("name").value.trim();
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const confirmPassword = document.getElementById("confirmPassword").value;

  if (password !== confirmPassword) {
    showMessage(registerMessage, "Password and confirm password must match.", "error");
    return;
  }

  setButtonState(registerButton, "Creating account...", true);

  try {
    const result = await apiRequest("/register", {
      method: "POST",
      body: { name, email, password },
    });

    showMessage(registerMessage, `${result.message} Account created for ${result.user.name}.`, "success");
    setTimeout(() => {
      goToHome(result.user);
    }, 350);
  } catch (error) {
    showMessage(registerMessage, error.message, "error");
  } finally {
    setButtonState(registerButton, "", false);
  }
});
