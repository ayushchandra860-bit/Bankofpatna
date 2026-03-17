const backgroundFrames = [
  "/images/bank-scene-1.svg",
  "/images/bank-scene-2.svg",
  "/images/bank-scene-3.svg",
];

async function apiRequest(path, options = {}) {
  const config = {
    method: options.method || "GET",
    headers: options.headers ? { ...options.headers } : {},
  };

  if (options.body !== undefined) {
    config.headers["Content-Type"] = "application/json";
    config.body = JSON.stringify(options.body);
  }

  const response = await fetch(path, config);
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : { message: await response.text() };

  if (!response.ok) {
    throw new Error(payload.error || payload.message || "Request failed.");
  }

  return payload;
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(Number(amount || 0));
}

function formatDate(date) {
  if (!date) {
    return "-";
  }

  return new Date(date).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showMessage(element, text, type = "success") {
  if (!element) {
    return;
  }

  element.textContent = text;
  element.className = `message ${type}`;
  showToast(text, type);
}

function clearMessage(element) {
  if (!element) {
    return;
  }

  element.textContent = "";
  element.className = "message hidden";
}

function setButtonState(button, loadingText, isLoading) {
  if (!button) {
    return;
  }

  if (!button.dataset.defaultText) {
    button.dataset.defaultText = button.textContent;
  }

  button.disabled = isLoading;
  button.textContent = isLoading ? loadingText : button.dataset.defaultText;
}

function getToastStack() {
  let stack = document.querySelector(".toast-stack");

  if (!stack) {
    stack = document.createElement("div");
    stack.className = "toast-stack";
    document.body.appendChild(stack);
  }

  return stack;
}

function showToast(text, type = "success") {
  const stack = getToastStack();
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = text;
  stack.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3200);
}

function downloadCsv(filename, rows) {
  const csvContent = rows
    .map((row) =>
      row
        .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
        .join(",")
    )
    .join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function getSession() {
  try {
    return await apiRequest("/session");
  } catch (_error) {
    return { loggedIn: false };
  }
}

function goToHome(user) {
  window.location.href = user.role === "admin" ? "/admin" : "/dashboard";
}

async function logout() {
  await apiRequest("/logout", { method: "POST" });
  window.location.href = "/login";
}

function setupBackgroundRotator() {
  if (document.querySelector(".background-stage")) {
    return;
  }

  const stage = document.createElement("div");
  stage.className = "background-stage";

  const slideA = document.createElement("div");
  const slideB = document.createElement("div");
  slideA.className = "background-slide is-active";
  slideB.className = "background-slide";
  slideA.style.backgroundImage = `url('${backgroundFrames[0]}')`;
  slideB.style.backgroundImage = `url('${backgroundFrames[1]}')`;

  stage.appendChild(slideA);
  stage.appendChild(slideB);
  document.body.prepend(stage);

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  const slides = [slideA, slideB];
  let visibleIndex = 0;
  let frameIndex = 1;

  setInterval(() => {
    visibleIndex = visibleIndex === 0 ? 1 : 0;
    frameIndex = (frameIndex + 1) % backgroundFrames.length;
    slides[visibleIndex].style.backgroundImage = `url('${backgroundFrames[frameIndex]}')`;
    slides[visibleIndex].classList.add("is-active");
    slides[visibleIndex === 0 ? 1 : 0].classList.remove("is-active");
  }, 8000);
}

function setupPageReadyState() {
  document.body.classList.add("page-ready");
}

function bootstrapVisuals() {
  setupBackgroundRotator();
  setupPageReadyState();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrapVisuals);
} else {
  bootstrapVisuals();
}

window.BankApp = {
  apiRequest,
  clearMessage,
  downloadCsv,
  escapeHtml,
  formatCurrency,
  formatDate,
  getSession,
  goToHome,
  logout,
  setButtonState,
  showMessage,
  showToast,
};
