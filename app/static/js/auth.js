const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bufToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

function base64ToBuf(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function deriveKey(password, salt, iterations) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function encryptBytes(key, data) {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, data);
  return { ciphertext, nonce };
}

async function decryptBytes(key, data, nonce) {
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, data);
}

async function handleLogin(form) {
  const formData = new FormData(form);
  const username = formData.get("username");
  const password = formData.get("password");
  const recoveryKeyInput = formData.get("recovery_key");
  const errorEl = document.getElementById("login-error");

  try {
    const response = await fetch("/api/v1/auth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ username, password }),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.detail || "Login failed");
    }

    const payload = await response.json();
    const { access_token: token, key_bundle: bundle } = payload;

    if (!bundle || !bundle.kdf_salt) {
      sessionStorage.removeItem("masterKey");
      localStorage.setItem("accessToken", token);
      window.location.href = "/app";
      return;
    }

    let masterKey;
    if (recoveryKeyInput) {
      const recoveryKeyRaw = base64ToBuf(recoveryKeyInput.trim());
      const recoveryCrypto = await crypto.subtle.importKey(
        "raw",
        recoveryKeyRaw,
        { name: "AES-GCM" },
        false,
        ["encrypt", "decrypt"]
      );
      const wrapped = base64ToBuf(bundle.recovery_wrapped_key);
      const nonce = new Uint8Array(base64ToBuf(bundle.recovery_wrapped_key_nonce));
      masterKey = await decryptBytes(recoveryCrypto, wrapped, nonce);
    } else {
      const salt = new Uint8Array(base64ToBuf(bundle.kdf_salt));
      const passwordKey = await deriveKey(password, salt, bundle.kdf_iters);
      const wrapped = base64ToBuf(bundle.wrapped_master_key);
      const nonce = new Uint8Array(base64ToBuf(bundle.wrapped_master_key_nonce));
      masterKey = await decryptBytes(passwordKey, wrapped, nonce);
    }

    sessionStorage.setItem("masterKey", bufToBase64(masterKey));
    localStorage.setItem("accessToken", token);
    window.location.href = "/app";
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove("hidden");
  }
}

async function handleRegister(form) {
  const formData = new FormData(form);
  const username = formData.get("username");
  const password = formData.get("password");
  const errorEl = document.getElementById("register-error");
  const recoveryEl = document.getElementById("recovery-key");

  try {
    const kdfSalt = crypto.getRandomValues(new Uint8Array(16));
    const kdfIters = 200000;
    const passwordKey = await deriveKey(password, kdfSalt, kdfIters);
    const masterKey = crypto.getRandomValues(new Uint8Array(32));

    const wrapped = await encryptBytes(passwordKey, masterKey);

    const recoveryKey = crypto.getRandomValues(new Uint8Array(32));
    const recoveryCrypto = await crypto.subtle.importKey(
      "raw",
      recoveryKey,
      { name: "AES-GCM" },
      false,
      ["encrypt", "decrypt"]
    );
    const recoveryWrapped = await encryptBytes(recoveryCrypto, masterKey);

    const recoveryDisplay = bufToBase64(recoveryKey);
    recoveryEl.textContent = recoveryDisplay;

    const registerPayload = {
      username,
      password,
      kdf_salt: bufToBase64(kdfSalt),
      kdf_iters: kdfIters,
      wrapped_master_key: bufToBase64(wrapped.ciphertext),
      wrapped_master_key_nonce: bufToBase64(wrapped.nonce),
      recovery_wrapped_key: bufToBase64(recoveryWrapped.ciphertext),
      recovery_wrapped_key_nonce: bufToBase64(recoveryWrapped.nonce),
    };

    const response = await fetch("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(registerPayload),
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.detail || "Registration failed");
    }

    await handleLogin(form);
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.classList.remove("hidden");
  }
}

const loginForm = document.getElementById("login-form");
if (loginForm) {
  const toggleRecovery = document.getElementById("toggle-recovery");
  const recoveryInput = document.getElementById("recovery-input");
  toggleRecovery.addEventListener("click", () => {
    recoveryInput.classList.toggle("hidden");
    toggleRecovery.textContent = recoveryInput.classList.contains("hidden")
      ? "Use recovery key instead"
      : "Use password instead";
  });
  loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    handleLogin(loginForm);
  });
}

const registerForm = document.getElementById("register-form");
if (registerForm) {
  registerForm.addEventListener("submit", (event) => {
    event.preventDefault();
    handleRegister(registerForm);
  });
}
