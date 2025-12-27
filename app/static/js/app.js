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

async function importAesKey(rawKey) {
  return crypto.subtle.importKey("raw", rawKey, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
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
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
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

async function encryptText(rawKey, text) {
  const key = await importAesKey(rawKey);
  const { ciphertext, nonce } = await encryptBytes(key, encoder.encode(text));
  return { value: bufToBase64(ciphertext), nonce: bufToBase64(nonce) };
}

async function decryptText(rawKey, value, nonce) {
  const key = await importAesKey(rawKey);
  const data = base64ToBuf(value);
  const iv = new Uint8Array(base64ToBuf(nonce));
  const decrypted = await decryptBytes(key, data, iv);
  return decoder.decode(decrypted);
}

async function encryptKey(rawParentKey, rawChildKey) {
  const key = await importAesKey(rawParentKey);
  const { ciphertext, nonce } = await encryptBytes(key, rawChildKey);
  return { value: bufToBase64(ciphertext), nonce: bufToBase64(nonce) };
}

async function decryptKey(rawParentKey, value, nonce) {
  const key = await importAesKey(rawParentKey);
  const data = base64ToBuf(value);
  const iv = new Uint8Array(base64ToBuf(nonce));
  return decryptBytes(key, data, iv);
}

const state = {
  token: localStorage.getItem("accessToken"),
  masterKey: null,
  currentFolderId: null,
  folderKeys: new Map(),
  folderCache: new Map(),
  fileCache: [],
  itemCache: new Map(),
  currentFolders: [],
  currentFiles: [],
  thumbnailCache: new Map(),
  thumbQueue: [],
  activeThumbs: 0,
  user: null,
  pendingUnlockFolder: null,
  lastActivity: Date.now(),
  selectedItem: null,
  selectedIds: new Set(),
  contextItem: null,
  pendingDeleteItems: [],
  viewerVideo: null,
  viewerShortcuts: true,
  viewerToastTimer: null,
  viewerOverlayTimer: null,
  actionMode: null,
  viewLocked: false,
};

const elements = {
  userLabel: document.getElementById("user-label"),
  itemGrid: document.getElementById("item-grid"),
  itemCount: document.getElementById("item-count"),
  emptyState: document.getElementById("empty-state"),
  breadcrumb: document.getElementById("breadcrumb"),
  search: document.getElementById("search"),
  sort: document.getElementById("sort"),
  fileInput: document.getElementById("file-input"),
  folderInput: document.getElementById("folder-input"),
  uploadButton: document.getElementById("upload-button"),
  newFolder: document.getElementById("new-folder"),
  lockModal: document.getElementById("lock-modal"),
  unlockForm: document.getElementById("unlock-form"),
  unlockError: document.getElementById("unlock-error"),
  lockSession: document.getElementById("lock-session"),
  logout: document.getElementById("logout"),
  folderModal: document.getElementById("folder-modal"),
  folderForm: document.getElementById("folder-form"),
  folderCancel: document.getElementById("folder-cancel"),
  folderLock: document.getElementById("folder-lock"),
  folderPassword: document.getElementById("folder-password"),
  folderError: document.getElementById("folder-error"),
  folderUnlockModal: document.getElementById("folder-unlock-modal"),
  folderUnlockForm: document.getElementById("folder-unlock-form"),
  folderUnlockError: document.getElementById("folder-unlock-error"),
  navRoot: document.getElementById("nav-root"),
  navLocked: document.getElementById("nav-locked"),
  navAdmin: document.getElementById("nav-admin"),
  adminPanel: document.getElementById("admin-panel"),
  itemSection: document.getElementById("item-section"),
  adminUsers: document.getElementById("admin-users"),
  adminBack: document.getElementById("admin-back"),
  selectionBar: document.getElementById("selection-bar"),
  selectionCount: document.getElementById("selection-count"),
  selectionClear: document.getElementById("selection-clear"),
  selectionDelete: document.getElementById("selection-delete"),
  itemModal: document.getElementById("item-modal"),
  itemForm: document.getElementById("item-form"),
  itemName: document.getElementById("item-name"),
  itemDestination: document.getElementById("item-destination"),
  itemCancel: document.getElementById("item-cancel"),
  itemTitle: document.getElementById("item-modal-title"),
  itemSubmit: document.getElementById("item-submit"),
  itemError: document.getElementById("item-error"),
  viewerModal: document.getElementById("viewer-modal"),
  viewerClose: document.getElementById("viewer-close"),
  viewerTitle: document.getElementById("viewer-title"),
  viewerMeta: document.getElementById("viewer-meta"),
  viewerBody: document.getElementById("viewer-body"),
  viewerPrev: document.getElementById("viewer-prev"),
  viewerNext: document.getElementById("viewer-next"),
  viewerDownload: document.getElementById("viewer-download"),
  viewerHelp: document.getElementById("viewer-help"),
  viewerHelpOverlay: document.getElementById("viewer-help-overlay"),
  viewerHelpClose: document.getElementById("viewer-help-close"),
  viewerToast: document.getElementById("viewer-toast"),
  viewerControls: document.getElementById("viewer-controls"),
  viewerPlay: document.getElementById("viewer-play"),
  viewerSeek: document.getElementById("viewer-seek"),
  viewerCurrent: document.getElementById("viewer-current"),
  viewerDuration: document.getElementById("viewer-duration"),
  viewerMute: document.getElementById("viewer-mute"),
  viewerVolume: document.getElementById("viewer-volume"),
  viewerFullscreen: document.getElementById("viewer-fullscreen"),
  contextMenu: document.getElementById("context-menu"),
  infoModal: document.getElementById("info-modal"),
  infoName: document.getElementById("info-name"),
  infoType: document.getElementById("info-type"),
  infoSize: document.getElementById("info-size"),
  infoDate: document.getElementById("info-date"),
  infoClose: document.getElementById("info-close"),
  confirmModal: document.getElementById("confirm-modal"),
  confirmDelete: document.getElementById("confirm-delete"),
  confirmCancel: document.getElementById("confirm-cancel"),
  uploadPanel: document.getElementById("upload-panel"),
  uploadList: document.getElementById("upload-list"),
  uploadClose: document.getElementById("upload-close"),
};

function show(element) {
  element.classList.remove("hidden");
  element.classList.add("flex");
}

function hide(element) {
  element.classList.add("hidden");
  element.classList.remove("flex");
}

function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (state.token) {
    headers.set("Authorization", `Bearer ${state.token}`);
  }
  return fetch(path, { ...options, headers });
}

function requireToken() {
  if (!state.token) {
    window.location.href = "/login";
  }
}

async function loadUser() {
  const response = await apiFetch("/api/v1/users/me");
  if (!response.ok) {
    window.location.href = "/login";
    return;
  }
  state.user = await response.json();
  elements.userLabel.textContent = state.user.username;
  if (state.user.is_admin) {
    elements.navAdmin.classList.remove("hidden");
  }
}

async function loadKeyBundle() {
  const response = await apiFetch("/api/v1/auth/key");
  if (!response.ok) {
    throw new Error("Unable to load key bundle");
  }
  return response.json();
}

function setMasterKey(rawKey) {
  state.masterKey = rawKey;
  sessionStorage.setItem("masterKey", bufToBase64(rawKey));
}

function clearMasterKey() {
  state.masterKey = null;
  sessionStorage.removeItem("masterKey");
}

async function unlockWithPassword(password) {
  const bundle = await loadKeyBundle();
  if (!bundle.kdf_salt) {
    return;
  }
  const salt = new Uint8Array(base64ToBuf(bundle.kdf_salt));
  const passwordKey = await deriveKey(password, salt, bundle.kdf_iters);
  const wrapped = base64ToBuf(bundle.wrapped_master_key);
  const nonce = new Uint8Array(base64ToBuf(bundle.wrapped_master_key_nonce));
  const masterKey = await decryptBytes(passwordKey, wrapped, nonce);
  setMasterKey(masterKey);
}

async function unlockWithRecovery(recoveryKey) {
  const bundle = await loadKeyBundle();
  const recoveryRaw = base64ToBuf(recoveryKey.trim());
  const recoveryCrypto = await crypto.subtle.importKey(
    "raw",
    recoveryRaw,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"]
  );
  const wrapped = base64ToBuf(bundle.recovery_wrapped_key);
  const nonce = new Uint8Array(base64ToBuf(bundle.recovery_wrapped_key_nonce));
  const masterKey = await decryptBytes(recoveryCrypto, wrapped, nonce);
  setMasterKey(masterKey);
}

async function ensureUnlocked() {
  if (state.masterKey) {
    return true;
  }
  const stored = sessionStorage.getItem("masterKey");
  if (stored) {
    state.masterKey = base64ToBuf(stored);
    return true;
  }
  if (!state.user || !state.user.is_admin) {
    show(elements.lockModal);
  }
  return false;
}

function setActivity() {
  state.lastActivity = Date.now();
}

function startInactivityTimer() {
  setInterval(() => {
    if (!state.masterKey) {
      return;
    }
    const idleMinutes = (Date.now() - state.lastActivity) / 1000 / 60;
    if (idleMinutes > 10) {
      clearMasterKey();
      show(elements.lockModal);
    }
  }, 30000);
}

async function getCurrentFolderKey() {
  if (state.currentFolderId === null) {
    return state.masterKey;
  }
  return state.folderKeys.get(state.currentFolderId) || null;
}

async function loadFolders() {
  const url = new URL("/api/v1/folders/", window.location.origin);
  if (state.currentFolderId) {
    url.searchParams.set("parent_id", state.currentFolderId);
  }
  const response = await apiFetch(url.toString());
  if (!response.ok) {
    return [];
  }
  const folders = await response.json();
  const parentKey = await getCurrentFolderKey();
  const decrypted = [];
  for (const folder of folders) {
    let name = "Locked";
    if (parentKey) {
      try {
        name = await decryptText(parentKey, folder.name_enc, folder.name_nonce);
      } catch (err) {
        name = "Encrypted folder";
      }
    }
    state.folderCache.set(folder.id, folder);
    if (!folder.is_locked && parentKey) {
      try {
        const folderKey = await decryptKey(parentKey, folder.key_enc, folder.key_nonce);
        state.folderKeys.set(folder.id, folderKey);
      } catch (err) {
        // Keep folder locked if key decryption fails.
      }
    }
    decrypted.push({ ...folder, name });
  }
  return decrypted;
}

async function loadFiles() {
  const url = new URL("/api/v1/files/", window.location.origin);
  if (state.currentFolderId) {
    url.searchParams.set("folder_id", state.currentFolderId);
  }
  const response = await apiFetch(url.toString());
  if (!response.ok) {
    return [];
  }
  const files = await response.json();
  const parentKey = await getCurrentFolderKey();
  const decrypted = [];
  for (const file of files) {
    let name = "Encrypted file";
    let mime = "";
    let size = 0;
    if (parentKey) {
      try {
        name = await decryptText(parentKey, file.name_enc, file.name_nonce);
        mime = await decryptText(parentKey, file.mime_enc, file.mime_nonce);
        const sizeText = await decryptText(parentKey, file.size_enc, file.size_nonce);
        size = Number(sizeText);
      } catch (err) {
        name = "Encrypted file";
      }
    }
    decrypted.push({ ...file, name, mime, size });
  }
  state.fileCache = decrypted;
  return decrypted;
}

function renderItems(folders, files) {
  const query = elements.search.value.trim().toLowerCase();
  let items = [
    ...folders.map((f) => ({ ...f, type: "folder" })),
    ...files.map((f) => ({ ...f, type: "file" })),
  ];

  if (state.viewLocked) {
    items = items.filter((item) => item.type === "folder" && item.is_locked);
  }

  if (query) {
    items = items.filter((item) => item.name.toLowerCase().includes(query));
  }

  const sort = elements.sort.value;
  items.sort((a, b) => {
    if (sort === "date") {
      return new Date(b.created_at) - new Date(a.created_at);
    }
    if (sort === "type") {
      return (a.mime || a.type).localeCompare(b.mime || b.type);
    }
    if (sort === "size") {
      return (b.size || 0) - (a.size || 0);
    }
    return a.name.localeCompare(b.name);
  });

  elements.itemGrid.innerHTML = "";
  elements.itemCount.textContent = `${items.length} items`;
  elements.emptyState.classList.toggle("hidden", items.length !== 0);
  state.itemCache.clear();

  items.forEach((item) => {
    state.itemCache.set(item.id, item);
    const card = document.createElement("button");
    card.className = `item-card${state.selectedIds.has(item.id) ? " selected" : ""}`;
    const icon = item.type === "folder" ? "&#128193;" : "&#128196;";
    const lock = item.is_locked ? "<span class=\"item-meta\">Locked</span>" : "";
    card.innerHTML = `
      <div class="item-check">&#10003;</div>
      <div class="item-thumb"><span class="item-icon">${icon}</span></div>
      <div class="item-name">${item.name}</div>
      <div class="item-meta">${item.type === "file" ? item.mime || "File" : "Folder"} ${lock}</div>
    `;
    card.addEventListener("click", (event) => {
      handleSelect(item, event.ctrlKey || event.metaKey);
    });
    card.addEventListener("dblclick", () => {
      if (item.type === "folder") {
        openFolder(item);
      } else {
        const selected = { ...item, itemType: "file" };
        openViewer(selected);
      }
    });
    card.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      handleSelect(item, true, true);
      showContextMenu(event.clientX, event.clientY, item);
    });
    elements.itemGrid.appendChild(card);

    const thumb = card.querySelector(".item-thumb");
    enqueueThumbnail(item, thumb);
  });

  const visibleIds = new Set(items.map((item) => item.id));
  state.selectedIds.forEach((id) => {
    if (!visibleIds.has(id)) {
      state.selectedIds.delete(id);
    }
  });

  updateSelectionBar();
  pruneThumbnails(visibleIds);
}

function updateSelectionBar() {
  const count = state.selectedIds.size;
  if (count > 0) {
    elements.selectionCount.textContent = String(count);
    elements.selectionBar.classList.remove("hidden");
    if (count === 1) {
      const id = Array.from(state.selectedIds)[0];
      const item = state.itemCache.get(id);
      state.selectedItem = item ? { ...item, itemType: item.type } : null;
    } else {
      state.selectedItem = null;
    }
  } else {
    elements.selectionBar.classList.add("hidden");
    state.selectedItem = null;
  }
}

function clearSelection() {
  state.selectedIds.clear();
  state.selectedItem = null;
  renderItems(state.currentFolders, state.currentFiles);
}

function handleSelect(item, additive, forceSingle = false) {
  if (!additive || forceSingle) {
    state.selectedIds.clear();
  }
  if (state.selectedIds.has(item.id) && additive && !forceSingle) {
    state.selectedIds.delete(item.id);
  } else {
    state.selectedIds.add(item.id);
  }

  state.selectedItem = state.selectedIds.size === 1 ? { ...item, itemType: item.type } : null;
  updateSelectionBar();
  renderItems(state.currentFolders, state.currentFiles);
}

function getSelectedItems() {
  const items = [];
  state.selectedIds.forEach((id) => {
    const item = state.itemCache.get(id);
    if (item) {
      items.push(item);
    }
  });
  return items;
}

function showContextMenu(x, y, item) {
  const menu = elements.contextMenu;
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
  menu.classList.remove("hidden");
  state.contextItem = item;

  const isFile = item.type === "file";
  const isImage = isFile && item.mime.startsWith("image/");
  const canCopy = isImage && navigator.clipboard && window.ClipboardItem;

  menu.querySelector('[data-action="preview"]').classList.toggle("disabled", !isFile);
  menu.querySelector('[data-action="download"]').classList.toggle("disabled", !isFile);
  menu.querySelector('[data-action="copy"]').classList.toggle("disabled", !canCopy);
}

function hideContextMenu() {
  elements.contextMenu.classList.add("hidden");
  state.contextItem = null;
}

function enqueueThumbnail(item, target) {
  if (!item || item.type !== "file" || !item.mime.startsWith("image/")) {
    return;
  }
  if (state.thumbnailCache.has(item.id)) {
    const url = state.thumbnailCache.get(item.id);
    target.innerHTML = `<img src="${url}" />`;
    return;
  }
  state.thumbQueue.push({ item, target });
  processThumbnailQueue();
}

async function processThumbnailQueue() {
  if (state.activeThumbs >= 3 || state.thumbQueue.length === 0) {
    return;
  }
  const next = state.thumbQueue.shift();
  state.activeThumbs += 1;
  try {
    const data = await decryptFileData(next.item);
    const blob = new Blob([data.raw], { type: data.mime });
    const url = URL.createObjectURL(blob);
    state.thumbnailCache.set(next.item.id, url);
    next.target.innerHTML = `<img src="${url}" />`;
  } catch (err) {
    next.target.textContent = "Preview";
  } finally {
    state.activeThumbs -= 1;
    processThumbnailQueue();
  }
}

function pruneThumbnails(visibleIds) {
  for (const [id, url] of state.thumbnailCache.entries()) {
    if (!visibleIds.has(id)) {
      URL.revokeObjectURL(url);
      state.thumbnailCache.delete(id);
    }
  }
}

async function downloadFile(item) {
  const data = await decryptFileData(item);
  const blob = new Blob([data.raw], { type: data.mime || "application/octet-stream" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = item.name;
  link.click();
}

async function copyImageToClipboard(item) {
  if (!item.mime.startsWith("image/")) {
    return;
  }
  if (!navigator.clipboard || !window.ClipboardItem) {
    return;
  }
  const data = await decryptFileData(item);
  const blob = new Blob([data.raw], { type: data.mime });
  const clipboardItem = new ClipboardItem({ [data.mime]: blob });
  await navigator.clipboard.write([clipboardItem]);
}

function showInfo(item) {
  elements.infoName.textContent = item.name;
  elements.infoType.textContent = item.type === "folder" ? "Folder" : item.mime || "File";
  elements.infoSize.textContent = item.type === "folder" ? "—" : `${item.size} bytes`;
  elements.infoDate.textContent = new Date(item.created_at).toLocaleString();
  show(elements.infoModal);
}

function requestDelete(items) {
  state.pendingDeleteItems = items;
  show(elements.confirmModal);
}

function uploadWithProgress(name, formData) {
  elements.uploadPanel.classList.remove("hidden");
  const item = document.createElement("div");
  item.className = "upload-item";
  item.innerHTML = `
    <div class="upload-name">${name}</div>
    <div class="upload-bar"><span></span></div>
  `;
  const bar = item.querySelector("span");
  elements.uploadList.appendChild(item);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/v1/files/upload");
    if (state.token) {
      xhr.setRequestHeader("Authorization", `Bearer ${state.token}`);
    }
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        bar.style.width = `${percent}%`;
      }
    });
    xhr.addEventListener("load", () => {
      bar.style.width = "100%";
      resolve(xhr.responseText);
      setTimeout(() => {
        item.remove();
        if (!elements.uploadList.children.length) {
          elements.uploadPanel.classList.add("hidden");
        }
      }, 800);
    });
    xhr.addEventListener("error", () => {
      item.classList.add("danger");
      reject(new Error("Upload failed"));
    });
    xhr.send(formData);
  });
}

async function performDelete() {
  const items = state.pendingDeleteItems;
  for (const item of items) {
    if (item.type === "folder") {
      await apiFetch(`/api/v1/folders/${item.id}`, { method: "DELETE" });
    } else {
      await apiFetch(`/api/v1/files/${item.id}`, { method: "DELETE" });
    }
  }
  state.pendingDeleteItems = [];
  state.selectedIds.clear();
  state.selectedItem = null;
  hide(elements.confirmModal);
  await refreshList();
}

async function refreshList() {
  if (!(await ensureUnlocked())) {
    return;
  }
  const folders = await loadFolders();
  const files = await loadFiles();
  state.currentFolders = folders;
  state.currentFiles = files;
  renderItems(folders, files);
}

async function openFolder(folder) {
  if (folder.is_locked && !state.folderKeys.has(folder.id)) {
    state.pendingUnlockFolder = folder;
    show(elements.folderUnlockModal);
    return;
  }
  state.selectedIds.clear();
  updateSelectionBar();
  state.currentFolderId = folder.id;
  elements.breadcrumb.textContent = folder.name;
  refreshList();
}

async function unlockFolder(password) {
  const folder = state.pendingUnlockFolder;
  if (!folder) {
    return;
  }
  const salt = new Uint8Array(base64ToBuf(folder.lock_salt));
  const key = await deriveKey(password, salt, folder.lock_iters);
  const wrapped = base64ToBuf(folder.lock_key_enc);
  const nonce = new Uint8Array(base64ToBuf(folder.lock_key_nonce));
  const folderKey = await decryptBytes(key, wrapped, nonce);
  state.folderKeys.set(folder.id, folderKey);
  hide(elements.folderUnlockModal);
  state.pendingUnlockFolder = null;
  state.currentFolderId = folder.id;
  elements.breadcrumb.textContent = folder.name;
  refreshList();
}

async function createFolder(name, lockPassword, parentId = state.currentFolderId, parentKey = null) {
  const activeKey = parentKey || (await getCurrentFolderKey());
  const folderKey = crypto.getRandomValues(new Uint8Array(32));
  const nameEnc = await encryptText(activeKey, name);
  const keyEnc = await encryptKey(activeKey, folderKey);

  const payload = {
    parent_id: parentId,
    name_enc: nameEnc.value,
    name_nonce: nameEnc.nonce,
    key_enc: keyEnc.value,
    key_nonce: keyEnc.nonce,
    is_locked: false,
    lock_salt: null,
    lock_iters: null,
    lock_key_enc: null,
    lock_key_nonce: null,
  };

  if (lockPassword) {
    const lockSalt = crypto.getRandomValues(new Uint8Array(16));
    const lockIters = 200000;
    const lockKey = await deriveKey(lockPassword, lockSalt, lockIters);
    const locked = await encryptBytes(lockKey, folderKey);
    payload.is_locked = true;
    payload.lock_salt = bufToBase64(lockSalt);
    payload.lock_iters = lockIters;
    payload.lock_key_enc = bufToBase64(locked.ciphertext);
    payload.lock_key_nonce = bufToBase64(locked.nonce);
  }

  const response = await apiFetch("/api/v1/folders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.detail || "Failed to create folder");
  }
  const created = await response.json();
  state.folderCache.set(created.id, created);
  state.folderKeys.set(created.id, folderKey);
  return created;
}

async function uploadEncryptedFile(file, folderId, parentKey) {
  const rawData = await file.arrayBuffer();
  const fileKeyRaw = crypto.getRandomValues(new Uint8Array(32));
  const fileKey = await importAesKey(fileKeyRaw);
  const encrypted = await encryptBytes(fileKey, rawData);
  const combined = new Uint8Array(encrypted.nonce.byteLength + encrypted.ciphertext.byteLength);
  combined.set(encrypted.nonce, 0);
  combined.set(new Uint8Array(encrypted.ciphertext), encrypted.nonce.byteLength);

  const fileKeyEnc = await encryptKey(parentKey, fileKeyRaw);
  const nameEnc = await encryptText(parentKey, file.name);
  const mimeEnc = await encryptText(parentKey, file.type || "application/octet-stream");
  const sizeEnc = await encryptText(parentKey, String(file.size));

  const formData = new FormData();
  formData.append("upload", new Blob([combined]), file.name);
  formData.append("name_enc", nameEnc.value);
  formData.append("name_nonce", nameEnc.nonce);
  formData.append("mime_enc", mimeEnc.value);
  formData.append("mime_nonce", mimeEnc.nonce);
  formData.append("file_key_enc", fileKeyEnc.value);
  formData.append("file_key_nonce", fileKeyEnc.nonce);
  formData.append("size_enc", sizeEnc.value);
  formData.append("size_nonce", sizeEnc.nonce);
  if (folderId) {
    formData.append("folder_id", folderId);
  }

  return uploadWithProgress(file.name, formData);
}

async function uploadFiles(files) {
  const parentKey = await getCurrentFolderKey();
  if (!parentKey) {
    show(elements.lockModal);
    return;
  }
  for (const file of files) {
    await uploadEncryptedFile(file, state.currentFolderId, parentKey);
  }
  await refreshList();
}

async function uploadFolderFiles(files) {
  const rootKey = await getCurrentFolderKey();
  if (!rootKey) {
    show(elements.lockModal);
    return;
  }
  const rootId = state.currentFolderId;
  const pathMap = new Map();

  for (const file of files) {
    const path = file.webkitRelativePath || file.name;
    const parts = path.split("/").filter(Boolean);
    let parentId = rootId;
    let parentKey = rootKey;

    for (const folderName of parts.slice(0, -1)) {
      const mapKey = `${parentId || "root"}:${folderName}`;
      if (!pathMap.has(mapKey)) {
        const created = await createFolder(folderName, "", parentId, parentKey);
        pathMap.set(mapKey, { id: created.id, key: state.folderKeys.get(created.id) });
      }
      const cached = pathMap.get(mapKey);
      parentId = cached.id;
      parentKey = cached.key;
    }

    await uploadEncryptedFile(file, parentId, parentKey);
  }
  await refreshList();
}

async function decryptFileData(file) {
  const parentKey = await getCurrentFolderKey();
  const fileKey = await decryptKey(parentKey, file.file_key_enc, file.file_key_nonce);
  const response = await apiFetch(`/api/v1/files/${file.id}/download`);
  if (!response.ok) {
    throw new Error("Unable to fetch file");
  }
  const encrypted = new Uint8Array(await response.arrayBuffer());
  const nonce = encrypted.slice(0, 12);
  const ciphertext = encrypted.slice(12);
  const raw = await decryptBytes(await importAesKey(fileKey), ciphertext, nonce);
  return { raw, mime: file.mime };
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) {
    return "0:00";
  }
  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${secs}`;
}

function showViewerToast(message) {
  elements.viewerToast.textContent = message;
  elements.viewerToast.classList.remove("hidden");
  clearTimeout(state.viewerToastTimer);
  state.viewerToastTimer = setTimeout(() => {
    elements.viewerToast.classList.add("hidden");
  }, 900);
}

function isTypingTarget(target) {
  if (!target) {
    return false;
  }
  const tag = target.tagName?.toLowerCase();
  return tag === "input" || tag === "textarea" || target.isContentEditable;
}

function showViewerOverlays() {
  elements.viewerModal.classList.remove("hide-overlays");
  clearTimeout(state.viewerOverlayTimer);
  state.viewerOverlayTimer = setTimeout(() => {
    elements.viewerModal.classList.add("hide-overlays");
  }, 3000);
}

function bindViewerOverlayActivity() {
  elements.viewerModal.addEventListener("mousemove", showViewerOverlays);
  elements.viewerModal.addEventListener("touchstart", showViewerOverlays, { passive: true });
  elements.viewerModal.addEventListener("keydown", showViewerOverlays);
}

function updateSeekUI(video) {
  elements.viewerCurrent.textContent = formatTime(video.currentTime);
  elements.viewerDuration.textContent = formatTime(video.duration);
  if (video.duration) {
    elements.viewerSeek.value = String(Math.floor((video.currentTime / video.duration) * 100));
  }
}

function savePlaybackPosition(fileId, time) {
  localStorage.setItem(`hv_playback_${fileId}`, String(time));
}

function loadPlaybackPosition(fileId) {
  const value = localStorage.getItem(`hv_playback_${fileId}`);
  return value ? Number(value) : 0;
}

function getFileIndex(fileId) {
  return state.fileCache.findIndex((file) => file.id === fileId);
}

async function openViewer(file) {
  if (!file || file.itemType !== "file") {
    return;
  }
  showViewerOverlays();
  elements.viewerTitle.textContent = file.name;
  elements.viewerMeta.textContent = file.mime || "File";
  elements.viewerBody.textContent = "Loading preview...";
  elements.viewerModal.classList.remove("hidden");

  let raw = file.raw;
  if (!raw) {
    try {
      const data = await decryptFileData(file);
      raw = data.raw;
      file.raw = raw;
    } catch (err) {
      elements.viewerBody.textContent = "Unable to load preview.";
      return;
    }
  }

  elements.viewerControls.classList.add("hidden");
  state.viewerVideo = null;

  if (file.mime.startsWith("image/")) {
    const blob = new Blob([raw], { type: file.mime });
    elements.viewerBody.innerHTML = `<img src="${URL.createObjectURL(blob)}" />`;
  } else if (file.mime.startsWith("video/")) {
    const blob = new Blob([raw], { type: file.mime });
    elements.viewerBody.innerHTML = `<video id="viewer-video" src="${URL.createObjectURL(blob)}" playsinline></video>`;
    const video = document.getElementById("viewer-video");
    state.viewerVideo = video;
    elements.viewerModal.classList.add("video-active");
    elements.viewerControls.classList.remove("hidden");
    video.controls = false;
    video.volume = Number(elements.viewerVolume.value);
    const saved = loadPlaybackPosition(file.id);
    if (saved) {
      video.currentTime = saved;
    }
    video.addEventListener("timeupdate", () => {
      updateSeekUI(video);
      savePlaybackPosition(file.id, video.currentTime);
    });
    video.addEventListener("loadedmetadata", () => {
      updateSeekUI(video);
    });
    video.addEventListener("play", () => {
      elements.viewerPlay.textContent = "||";
      showViewerToast("Playing");
    });
    video.addEventListener("pause", () => {
      elements.viewerPlay.textContent = "▶";
      showViewerToast("Paused");
    });
    elements.viewerPlay.textContent = video.paused ? "▶" : "||";
    showViewerOverlays();
  } else if (file.mime === "application/pdf") {
    const blob = new Blob([raw], { type: file.mime });
    elements.viewerBody.innerHTML = `<iframe src="${URL.createObjectURL(blob)}"></iframe>`;
    elements.viewerModal.classList.remove("video-active");
  } else if (file.mime.startsWith("text/") || file.mime.includes("json") || file.mime.includes("csv")) {
    elements.viewerBody.innerHTML = `<pre>${decoder.decode(raw)}</pre>`;
    elements.viewerModal.classList.remove("video-active");
  } else {
    elements.viewerBody.textContent = "Preview not available for this file.";
    elements.viewerModal.classList.remove("video-active");
  }

  elements.viewerDownload.onclick = () => {
    const blob = new Blob([raw], { type: file.mime || "application/octet-stream" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = file.name;
    link.click();
  };

  state.selectedItem = file;
}

async function viewerNavigate(direction) {
  const current = state.selectedItem;
  if (!current || current.itemType !== "file") {
    return;
  }
  const index = getFileIndex(current.id);
  if (index < 0) {
    return;
  }
  const nextIndex = (index + direction + state.fileCache.length) % state.fileCache.length;
  const nextFile = { ...state.fileCache[nextIndex], itemType: "file" };
  await openViewer(nextFile);
}


async function buildDestinationOptions() {
  elements.itemDestination.innerHTML = '<option value="">Root</option>';
  const rootKey = state.masterKey;
  const queue = [{ id: null, key: rootKey }];
  const seen = new Set();

  while (queue.length > 0) {
    const { id, key } = queue.shift();
    const url = new URL("/api/v1/folders/", window.location.origin);
    if (id) {
      url.searchParams.set("parent_id", id);
    }
    const response = await apiFetch(url.toString());
    if (!response.ok) {
      continue;
    }
    const folders = await response.json();
    for (const folder of folders) {
      if (seen.has(folder.id)) {
        continue;
      }
      const name = await decryptText(key, folder.name_enc, folder.name_nonce);
      state.folderCache.set(folder.id, folder);
      let folderKey = null;
      if (!folder.is_locked) {
        folderKey = await decryptKey(key, folder.key_enc, folder.key_nonce);
        state.folderKeys.set(folder.id, folderKey);
      } else if (state.folderKeys.has(folder.id)) {
        folderKey = state.folderKeys.get(folder.id);
      }
      const option = document.createElement("option");
      option.value = folder.id;
      option.textContent = folder.is_locked && !folderKey ? `${name} (locked)` : name;
      option.disabled = folder.is_locked && !folderKey;
      elements.itemDestination.appendChild(option);
      seen.add(folder.id);
      if (folderKey) {
        queue.push({ id: folder.id, key: folderKey });
      }
    }
  }
}

function showItemModal(mode) {
  state.actionMode = mode;
  const item = state.selectedItem;
  if (!item) {
    return;
  }
  state.selectedItem = { ...item, itemType: item.itemType || item.type };
  elements.itemTitle.textContent =
    mode === "rename" ? "Rename" : mode === "move" ? "Move" : "Copy";
  elements.itemName.value = item.name;
  elements.itemDestination.classList.toggle("hidden", mode === "rename");
  elements.itemSubmit.textContent = mode === "copy" ? "Copy" : "Save";
  show(elements.itemModal);
  if (mode !== "rename") {
    buildDestinationOptions();
  }
}

async function handleItemSubmit() {
  const item = state.selectedItem;
  if (!item) {
    return;
  }
  const mode = state.actionMode;
  const newName = elements.itemName.value.trim();
  const destinationId = elements.itemDestination.value || null;
  const currentKey = await getCurrentFolderKey();
  const destinationKey = destinationId ? state.folderKeys.get(destinationId) : state.masterKey;

  if (!destinationKey && mode !== "rename") {
    throw new Error("Destination folder is locked.");
  }

  if (item.itemType === "file") {
    const fileKey = await decryptKey(currentKey, item.file_key_enc, item.file_key_nonce);
    const nameEnc = await encryptText(destinationKey || currentKey, newName);
    const mimeEnc = await encryptText(destinationKey || currentKey, item.mime);
    const sizeEnc = await encryptText(destinationKey || currentKey, String(item.size));
    const fileKeyEnc = await encryptKey(destinationKey || currentKey, fileKey);

    const payload = {
      folder_id: mode === "rename" ? item.folder_id : destinationId,
      name_enc: nameEnc.value,
      name_nonce: nameEnc.nonce,
      mime_enc: mimeEnc.value,
      mime_nonce: mimeEnc.nonce,
      file_key_enc: fileKeyEnc.value,
      file_key_nonce: fileKeyEnc.nonce,
      size_enc: sizeEnc.value,
      size_nonce: sizeEnc.nonce,
    };

    if (mode === "copy") {
      await apiFetch(`/api/v1/files/${item.id}/copy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } else {
      await apiFetch(`/api/v1/files/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    }
  } else {
    const folderKey = state.folderKeys.get(item.id);
    if (!folderKey) {
      throw new Error("Unlock folder before moving or copying.");
    }
    const nameEnc = await encryptText(destinationKey || currentKey, newName);
    const keyEnc = await encryptKey(destinationKey || currentKey, folderKey);
    const payload = {
      parent_id: mode === "rename" ? item.parent_id : destinationId,
      name_enc: nameEnc.value,
      name_nonce: nameEnc.nonce,
      key_enc: keyEnc.value,
      key_nonce: keyEnc.nonce,
      is_locked: item.is_locked,
      lock_salt: item.lock_salt,
      lock_iters: item.lock_iters,
      lock_key_enc: item.lock_key_enc,
      lock_key_nonce: item.lock_key_nonce,
    };

    if (mode === "copy") {
      await apiFetch(`/api/v1/folders/${item.id}/copy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } else {
      await apiFetch(`/api/v1/folders/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    }
  }

  hide(elements.itemModal);
  await refreshList();
}

async function toggleFolderLock() {
  const item = state.selectedItem;
  if (!item || item.itemType !== "folder") {
    return;
  }
  const folderKey = state.folderKeys.get(item.id);
  if (!folderKey && !item.is_locked) {
    throw new Error("Unlock folder key first.");
  }

  if (!item.is_locked) {
    const password = window.prompt("Set a folder password:");
    if (!password) {
      return;
    }
    const lockSalt = crypto.getRandomValues(new Uint8Array(16));
    const lockIters = 200000;
    const lockKey = await deriveKey(password, lockSalt, lockIters);
    const locked = await encryptBytes(lockKey, folderKey);
    await apiFetch(`/api/v1/folders/${item.id}/lock`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        is_locked: true,
        lock_salt: bufToBase64(lockSalt),
        lock_iters: lockIters,
        lock_key_enc: bufToBase64(locked.ciphertext),
        lock_key_nonce: bufToBase64(locked.nonce),
      }),
    });
  } else {
    const password = window.prompt("Enter current folder password:");
    if (!password) {
      return;
    }
    const lockSalt = new Uint8Array(base64ToBuf(item.lock_salt));
    const lockKey = await deriveKey(password, lockSalt, item.lock_iters);
    const wrapped = base64ToBuf(item.lock_key_enc);
    const nonce = new Uint8Array(base64ToBuf(item.lock_key_nonce));
    const decryptedFolderKey = await decryptBytes(lockKey, wrapped, nonce);
    const newPassword = window.prompt("New password (leave blank to remove):");
    if (!newPassword) {
      await apiFetch(`/api/v1/folders/${item.id}/lock`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_locked: false,
          lock_salt: null,
          lock_iters: null,
          lock_key_enc: null,
          lock_key_nonce: null,
        }),
      });
    } else {
      const newSalt = crypto.getRandomValues(new Uint8Array(16));
      const newIters = 200000;
      const newKey = await deriveKey(newPassword, newSalt, newIters);
      const locked = await encryptBytes(newKey, decryptedFolderKey);
      await apiFetch(`/api/v1/folders/${item.id}/lock`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_locked: true,
          lock_salt: bufToBase64(newSalt),
          lock_iters: newIters,
          lock_key_enc: bufToBase64(locked.ciphertext),
          lock_key_nonce: bufToBase64(locked.nonce),
        }),
      });
    }
  }

  await refreshList();
}

async function showAdmin() {
  elements.itemSection.classList.add("hidden");
  elements.adminPanel.classList.remove("hidden");
  const response = await apiFetch("/api/v1/users");
  if (!response.ok) {
    elements.adminUsers.textContent = "Unable to load users.";
    return;
  }
  const users = await response.json();
  elements.adminUsers.innerHTML = "";
  users.forEach((user) => {
    const row = document.createElement("div");
    row.className = "flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/80 p-4";
    row.innerHTML = `
      <div class="flex items-center justify-between">
        <div>
          <div class="font-semibold">${user.username}</div>
          <div class="text-xs text-slate-500">${user.is_admin ? "Admin" : "User"}</div>
        </div>
        <span class="text-xs text-slate-400">${user.is_active ? "Active" : "Inactive"}</span>
      </div>
      <form class="flex flex-col gap-2">
        <input type="password" name="new_password" class="input" placeholder="New password (requires recovery key to unlock data)" />
        <button class="button-primary rounded-2xl py-2">Reset password</button>
      </form>
    `;
    const form = row.querySelector("form");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const fd = new FormData(form);
      const newPassword = fd.get("new_password");
      if (!newPassword) {
        return;
      }
      await apiFetch(`/api/v1/users/${user.id}/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ new_password: newPassword }),
      });
      form.reset();
    });
    elements.adminUsers.appendChild(row);
  });
}

async function init() {
  requireToken();
  await loadUser();
  const unlocked = await ensureUnlocked();
  if (unlocked) {
    await refreshList();
  } else if (state.user.is_admin) {
    showAdmin();
  }
  startInactivityTimer();
  bindViewerOverlayActivity();
}

init();

window.addEventListener("mousemove", setActivity);
window.addEventListener("keydown", setActivity);

if (elements.search) {
  elements.search.addEventListener("input", refreshList);
}

if (elements.sort) {
  elements.sort.addEventListener("change", refreshList);
}

if (elements.fileInput) {
  elements.fileInput.addEventListener("change", (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length > 0) {
      uploadFiles(files);
    }
  });
}

if (elements.uploadButton) {
  elements.uploadButton.addEventListener("click", () => {
    elements.fileInput.click();
  });
}

if (elements.uploadClose) {
  elements.uploadClose.addEventListener("click", () => {
    elements.uploadPanel.classList.add("hidden");
  });
}

if (elements.folderInput) {
  elements.folderInput.addEventListener("change", (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length > 0) {
      uploadFolderFiles(files);
    }
  });
}

if (elements.itemSection) {
  elements.itemSection.addEventListener("dragover", (event) => {
    event.preventDefault();
    elements.itemSection.classList.add("ring-2", "ring-sky-400");
  });
  elements.itemSection.addEventListener("dragleave", () => {
    elements.itemSection.classList.remove("ring-2", "ring-sky-400");
  });
  elements.itemSection.addEventListener("drop", (event) => {
    event.preventDefault();
    elements.itemSection.classList.remove("ring-2", "ring-sky-400");
    const files = Array.from(event.dataTransfer.files || []);
    if (files.length > 0) {
      uploadFiles(files);
    }
  });
}

if (elements.itemGrid) {
  elements.itemGrid.addEventListener("click", (event) => {
    if (event.target === elements.itemGrid) {
      clearSelection();
    }
  });
}

if (elements.newFolder) {
  elements.newFolder.addEventListener("click", () => {
    show(elements.folderModal);
  });
}

if (elements.folderCancel) {
  elements.folderCancel.addEventListener("click", () => {
    hide(elements.folderModal);
  });
}

if (elements.folderLock) {
  elements.folderLock.addEventListener("change", () => {
    elements.folderPassword.classList.toggle("hidden", !elements.folderLock.checked);
  });
}

if (elements.folderForm) {
  elements.folderForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fd = new FormData(elements.folderForm);
    const name = fd.get("name");
    const password = elements.folderLock.checked ? elements.folderPassword.value : "";
    try {
      await createFolder(name, password);
      await refreshList();
      elements.folderForm.reset();
      elements.folderPassword.classList.add("hidden");
      hide(elements.folderModal);
    } catch (err) {
      elements.folderError.textContent = err.message;
      elements.folderError.classList.remove("hidden");
    }
  });
}

if (elements.folderUnlockForm) {
  elements.folderUnlockForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fd = new FormData(elements.folderUnlockForm);
    const password = fd.get("password");
    try {
      await unlockFolder(password);
      elements.folderUnlockForm.reset();
    } catch (err) {
      elements.folderUnlockError.textContent = "Invalid password";
      elements.folderUnlockError.classList.remove("hidden");
    }
  });
}

if (elements.unlockForm) {
  elements.unlockForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fd = new FormData(elements.unlockForm);
    const password = fd.get("password");
    try {
      await unlockWithPassword(password);
      hide(elements.lockModal);
      elements.unlockForm.reset();
      refreshList();
    } catch (err) {
      elements.unlockError.textContent = "Unable to unlock with password";
      elements.unlockError.classList.remove("hidden");
    }
  });
}

if (elements.lockSession) {
  elements.lockSession.addEventListener("click", () => {
    clearMasterKey();
    show(elements.lockModal);
  });
}

if (elements.viewerClose) {
  elements.viewerClose.addEventListener("click", () => {
    elements.viewerModal.classList.add("hidden");
    if (state.viewerVideo) {
      state.viewerVideo.pause();
    }
    elements.viewerModal.classList.remove("video-active");
    elements.viewerModal.classList.remove("hide-overlays");
  });
}

if (elements.viewerPrev) {
  elements.viewerPrev.addEventListener("click", () => viewerNavigate(-1));
}

if (elements.viewerNext) {
  elements.viewerNext.addEventListener("click", () => viewerNavigate(1));
}

if (elements.viewerPlay) {
  elements.viewerPlay.addEventListener("click", () => {
    if (!state.viewerVideo) {
      return;
    }
    if (state.viewerVideo.paused) {
      state.viewerVideo.play();
    } else {
      state.viewerVideo.pause();
    }
  });
}

if (elements.viewerSeek) {
  elements.viewerSeek.addEventListener("input", (event) => {
    if (!state.viewerVideo) {
      return;
    }
    const value = Number(event.target.value);
    const time = (value / 100) * state.viewerVideo.duration;
    state.viewerVideo.currentTime = Math.min(Math.max(time, 0), state.viewerVideo.duration || 0);
  });
}

if (elements.viewerVolume) {
  elements.viewerVolume.addEventListener("input", (event) => {
    if (!state.viewerVideo) {
      return;
    }
    const value = Number(event.target.value);
    state.viewerVideo.volume = value;
    state.viewerVideo.muted = value === 0;
    elements.viewerMute.textContent = value === 0 ? "🔇" : "🔊";
    showViewerToast(`Volume ${Math.round(value * 100)}%`);
  });
}

if (elements.viewerMute) {
  elements.viewerMute.addEventListener("click", () => {
    if (!state.viewerVideo) {
      return;
    }
    state.viewerVideo.muted = !state.viewerVideo.muted;
    elements.viewerMute.textContent = state.viewerVideo.muted ? "🔇" : "🔊";
    showViewerToast(state.viewerVideo.muted ? "Muted" : "Unmuted");
  });
}

if (elements.viewerFullscreen) {
  elements.viewerFullscreen.addEventListener("click", () => {
    if (!document.fullscreenElement) {
      elements.viewerModal.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  });
}

if (elements.viewerHelp) {
  elements.viewerHelp.addEventListener("click", () => {
    elements.viewerHelpOverlay.classList.remove("hidden");
  });
}

if (elements.viewerHelpClose) {
  elements.viewerHelpClose.addEventListener("click", () => {
    elements.viewerHelpOverlay.classList.add("hidden");
  });
}

document.addEventListener("keydown", (event) => {
  if (!state.viewerVideo || elements.viewerModal.classList.contains("hidden")) {
    return;
  }
  if (isTypingTarget(event.target)) {
    return;
  }
  const key = event.key;
    if (key === " ") {
      event.preventDefault();
      if (state.viewerVideo.paused) {
        state.viewerVideo.play();
      } else {
        state.viewerVideo.pause();
      }
      return;
    }
    if (key === "ArrowRight") {
      event.preventDefault();
      state.viewerVideo.currentTime = Math.min(
        state.viewerVideo.currentTime + 10,
        state.viewerVideo.duration || state.viewerVideo.currentTime
      );
      showViewerToast("+10s");
      return;
    }
    if (key === "ArrowLeft") {
      event.preventDefault();
      state.viewerVideo.currentTime = Math.max(state.viewerVideo.currentTime - 10, 0);
      showViewerToast("-10s");
      return;
    }
    if (key === "ArrowUp") {
      event.preventDefault();
      const next = Math.min(state.viewerVideo.volume + 0.05, 1);
      state.viewerVideo.volume = next;
      elements.viewerVolume.value = String(next);
      elements.viewerMute.textContent = next === 0 ? "🔇" : "🔊";
      showViewerToast(`Volume ${Math.round(next * 100)}%`);
      return;
    }
    if (key === "ArrowDown") {
      event.preventDefault();
      const next = Math.max(state.viewerVideo.volume - 0.05, 0);
      state.viewerVideo.volume = next;
      elements.viewerVolume.value = String(next);
      elements.viewerMute.textContent = next === 0 ? "🔇" : "🔊";
      showViewerToast(`Volume ${Math.round(next * 100)}%`);
      return;
    }
  if (key >= "0" && key <= "9") {
    event.preventDefault();
    const percent = Number(key) * 10;
    if (state.viewerVideo.duration) {
      state.viewerVideo.currentTime = (percent / 100) * state.viewerVideo.duration;
      showViewerToast(`Jumped to ${percent}%`);
    }
  }
});

document.addEventListener("fullscreenchange", () => {
  if (!state.viewerVideo) {
    return;
  }
  if (document.fullscreenElement) {
    elements.viewerControls.classList.remove("hidden");
    showViewerOverlays();
  }
});

if (elements.logout) {
  elements.logout.addEventListener("click", () => {
    localStorage.removeItem("accessToken");
    sessionStorage.removeItem("masterKey");
    window.location.href = "/login";
  });
}

if (elements.navRoot) {
  elements.navRoot.addEventListener("click", () => {
    state.currentFolderId = null;
    elements.breadcrumb.textContent = "All files";
    state.viewLocked = false;
    state.selectedIds.clear();
    updateSelectionBar();
    refreshList();
  });
}

if (elements.navLocked) {
  elements.navLocked.addEventListener("click", () => {
    state.currentFolderId = null;
    elements.breadcrumb.textContent = "Locked folders";
    state.viewLocked = true;
    state.selectedIds.clear();
    updateSelectionBar();
    refreshList();
  });
}

if (elements.selectionClear) {
  elements.selectionClear.addEventListener("click", () => {
    state.selectedIds.clear();
    state.selectedItem = null;
    updateSelectionBar();
    renderItems(state.currentFolders, state.currentFiles);
  });
}

if (elements.selectionDelete) {
  elements.selectionDelete.addEventListener("click", () => {
    const items = getSelectedItems();
    if (items.length > 0) {
      requestDelete(items);
    }
  });
}

if (elements.contextMenu) {
  elements.contextMenu.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button || button.classList.contains("disabled")) {
      return;
    }
    const action = button.dataset.action;
    const item = state.contextItem;
    hideContextMenu();
    if (!item) {
      return;
    }

    if (action === "preview" && item.type === "file") {
      await openViewer({ ...item, itemType: "file" });
    } else if (action === "download" && item.type === "file") {
      await downloadFile(item);
    } else if (action === "info") {
      showInfo(item);
    } else if (action === "move") {
      state.selectedItem = { ...item, itemType: item.type };
      showItemModal("move");
    } else if (action === "rename") {
      state.selectedItem = { ...item, itemType: item.type };
      showItemModal("rename");
    } else if (action === "copy") {
      await copyImageToClipboard(item);
    } else if (action === "delete") {
      requestDelete([item]);
    }
  });
}

if (elements.infoClose) {
  elements.infoClose.addEventListener("click", () => {
    hide(elements.infoModal);
  });
}

if (elements.confirmCancel) {
  elements.confirmCancel.addEventListener("click", () => {
    state.pendingDeleteItems = [];
    hide(elements.confirmModal);
  });
}

if (elements.confirmDelete) {
  elements.confirmDelete.addEventListener("click", () => {
    performDelete();
  });
}

document.addEventListener("click", (event) => {
  if (elements.contextMenu && !elements.contextMenu.contains(event.target)) {
    hideContextMenu();
  }
});

document.addEventListener("contextmenu", (event) => {
  if (!event.target.closest(".item-card")) {
    hideContextMenu();
  }
});

if (elements.itemForm) {
  elements.itemForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await handleItemSubmit();
      elements.itemForm.reset();
      elements.itemError.classList.add("hidden");
    } catch (err) {
      elements.itemError.textContent = err.message;
      elements.itemError.classList.remove("hidden");
    }
  });
}

if (elements.itemCancel) {
  elements.itemCancel.addEventListener("click", () => {
    hide(elements.itemModal);
  });
}

if (elements.navAdmin) {
  elements.navAdmin.addEventListener("click", () => {
    showAdmin();
  });
}

if (elements.adminBack) {
  elements.adminBack.addEventListener("click", () => {
    elements.adminPanel.classList.add("hidden");
    elements.itemSection.classList.remove("hidden");
  });
}
