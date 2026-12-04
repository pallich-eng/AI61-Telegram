import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInAnonymously } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getDatabase, onValue, push, ref, serverTimestamp, set } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyCtNdWcwKyJo3I_CdWV37ai5HErzWiQ5MA",
  authDomain: "ai61-telegram.firebaseapp.com",
  databaseURL: "https://ai61-telegram-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "ai61-telegram",
  storageBucket: "ai61-telegram.firebasestorage.app",
  messagingSenderId: "403903308207",
  appId: "1:403903308207:web:cf2a8f90876028909bcf5a",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);
const state = {
  user: null,
  nickname: localStorage.getItem("ai61-chat-nickname") || "",
  messages: [],
  receipts: {},
  messagesLoaded: false,
  receiptsLoaded: false,
  initialised: false,
  unreadDividerId: null,
  didInitialScroll: false,
  observer: null,
  newMessageCount: 0,
  toastTimer: 0,
  stopMessages: null,
  stopReceipts: null,
};

const elements = {
  connection: document.querySelector("#connection-status"),
  connectionLabel: document.querySelector("#connection-label"),
  changeName: document.querySelector("#change-name"),
  profileName: document.querySelector("#profile-name"),
  history: document.querySelector("#history-scroll"),
  messageList: document.querySelector("#message-list"),
  historyLoading: document.querySelector("#history-loading"),
  jumpLatest: document.querySelector("#jump-latest"),
  messageForm: document.querySelector("#message-form"),
  messageInput: document.querySelector("#message-input"),
  sendButton: document.querySelector("#send-button"),
  emojiToggle: document.querySelector("#emoji-toggle"),
  emojiPicker: document.querySelector("#emoji-picker"),
  modal: document.querySelector("#nickname-modal"),
  nicknameForm: document.querySelector("#nickname-form"),
  nicknameInput: document.querySelector("#nickname-input"),
  nicknameError: document.querySelector("#nickname-error"),
  joinButton: document.querySelector("#join-button"),
  toast: document.querySelector("#toast"),
};

const dateFormatter = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });
const timeFormatter = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
let firebaseConnected = false;
let authReadyResolve;
const authReady = new Promise((resolve) => { authReadyResolve = resolve; });
onAuthStateChanged(auth, (user) => authReadyResolve(user));
onValue(ref(database, ".info/connected"), (snapshot) => {
  firebaseConnected = snapshot.val() === true;
  updateConnection();
});

window.addEventListener("online", updateConnection);
window.addEventListener("offline", updateConnection);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") markVisibleMessagesRead();
});
elements.history.addEventListener("scroll", updateJumpButton, { passive: true });
elements.jumpLatest.addEventListener("click", () => scrollToLatest(true));
elements.changeName.addEventListener("click", () => openNicknameModal(state.nickname));
elements.nicknameForm.addEventListener("submit", submitNickname);
elements.messageForm.addEventListener("submit", sendMessage);
elements.emojiToggle.addEventListener("click", () => {
  const opening = elements.emojiPicker.hidden;
  elements.emojiPicker.hidden = !opening;
  elements.emojiToggle.setAttribute("aria-expanded", String(opening));
});
elements.emojiPicker.addEventListener("click", (event) => {
  const button = event.target.closest("[data-emoji]");
  if (!button) return;
  const input = elements.messageInput;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  input.setRangeText(button.dataset.emoji, start, end, "end");
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.focus();
  elements.emojiPicker.hidden = true;
  elements.emojiToggle.setAttribute("aria-expanded", "false");
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".composer-tools") && !event.target.closest("#emoji-picker")) {
    elements.emojiPicker.hidden = true;
    elements.emojiToggle.setAttribute("aria-expanded", "false");
  }
});
elements.messageInput.addEventListener("input", () => {
  elements.messageInput.style.height = "auto";
  elements.messageInput.style.height = `${Math.min(elements.messageInput.scrollHeight, 110)}px`;
  elements.sendButton.disabled = !elements.messageInput.value.trim();
});
elements.messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    elements.messageForm.requestSubmit();
  }
});

updateConnection();
state.nickname = state.nickname.trim().replace(/\s+/g, " ").slice(0, 32);
openNicknameModal(state.nickname);

function cleanNickname(value) {
  return value.trim().replace(/\s+/g, " ").slice(0, 32);
}

function openNicknameModal(value = "") {
  elements.nicknameInput.value = value;
  elements.nicknameError.hidden = true;
  elements.modal.hidden = false;
  requestAnimationFrame(() => elements.nicknameInput.focus());
}

async function submitNickname(event) {
  event.preventDefault();
  const nickname = cleanNickname(elements.nicknameInput.value);
  if (!nickname) {
    showNicknameError("Please enter a nickname to join.");
    return;
  }
  if (!navigator.onLine) {
    showNicknameError("You appear to be offline. Reconnect and try again.");
    return;
  }

  elements.joinButton.disabled = true;
  elements.joinButton.querySelector("span:first-child").textContent = "Connecting…";
  elements.nicknameError.hidden = true;
  try {
    let user = await authReady;
    if (!user) user = (await signInAnonymously(auth)).user;
    state.user = user;
    state.nickname = nickname;
    localStorage.setItem("ai61-chat-nickname", nickname);
    elements.modal.hidden = true;
    elements.profileName.textContent = nickname;
    elements.changeName.hidden = false;
    elements.messageInput.disabled = false;
    elements.emojiToggle.disabled = false;
    elements.messageInput.focus();
    listenForChat();
  } catch (error) {
    console.error("Firebase sign-in failed", error);
    showNicknameError(authErrorMessage(error));
  } finally {
    elements.joinButton.disabled = false;
    elements.joinButton.querySelector("span:first-child").textContent = "Join the conversation";
  }
}

function showNicknameError(message) {
  elements.nicknameError.textContent = message;
  elements.nicknameError.hidden = false;
}

function listenForChat() {
  state.stopMessages?.();
  state.stopReceipts?.();
  state.stopMessages = onValue(ref(database, "messages"), (snapshot) => {
    const previousLatestId = state.messages.at(-1)?.id;
    const wasNearBottom = isNearBottom();
    state.messages = Object.entries(snapshot.val() || {})
      .map(([id, message]) => ({ id, ...message }))
      .sort((left, right) => (left.createdAt || 0) - (right.createdAt || 0) || left.id.localeCompare(right.id));
    state.messagesLoaded = true;
    elements.historyLoading.hidden = true;
    initialiseReadState();
    renderMessages();
    const latestId = state.messages.at(-1)?.id;
    if (!state.didInitialScroll) {
      state.didInitialScroll = true;
      requestAnimationFrame(() => scrollToLatest(false));
    } else if (latestId && latestId !== previousLatestId) {
      if (wasNearBottom) requestAnimationFrame(() => scrollToLatest(false));
      else {
        state.newMessageCount += 1;
        updateJumpButton();
      }
    }
  }, (error) => showToast(authErrorMessage(error)));

  state.stopReceipts = onValue(ref(database, "readReceipts"), (snapshot) => {
    state.receipts = snapshot.val() || {};
    state.receiptsLoaded = true;
    initialiseReadState();
    renderMessages();
  }, (error) => showToast(authErrorMessage(error)));
}

function initialiseReadState() {
  if (state.initialised || !state.messagesLoaded || !state.receiptsLoaded) return;
  state.unreadDividerId = state.messages.find((message) =>
    message.senderId !== state.user.uid && !state.receipts[message.id]?.[state.user.uid]
  )?.id || null;
  state.initialised = true;
}

function renderMessages() {
  if (!state.messagesLoaded || !state.receiptsLoaded) return;
  state.observer?.disconnect();
  elements.messageList.replaceChildren();
  if (state.messages.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = '<div class="empty-icon" aria-hidden="true">✳</div><strong>It’s quiet in here.</strong><p>Start the conversation with a friendly hello.</p>';
    elements.messageList.append(empty);
    return;
  }

  state.observer = new IntersectionObserver((entries) => {
    if (document.visibilityState !== "visible") return;
    for (const entry of entries) {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.55) markRead(entry.target.dataset.messageId);
    }
  }, { root: elements.history, threshold: [0.55] });

  let previousDate = "";
  for (const message of state.messages) {
    const sentAt = message.createdAt ? new Date(message.createdAt) : null;
    const dayLabel = sentAt && !Number.isNaN(sentAt.getTime()) ? dateFormatter.format(sentAt) : "Today";
    if (dayLabel !== previousDate) {
      const divider = document.createElement("div");
      divider.className = "day-divider";
      divider.textContent = dayLabel;
      elements.messageList.append(divider);
      previousDate = dayLabel;
    }
    if (message.id === state.unreadDividerId) {
      const unread = document.createElement("div");
      unread.className = "unread-divider";
      unread.textContent = "Unread messages";
      elements.messageList.append(unread);
    }
    elements.messageList.append(createMessageElement(message, sentAt));
  }
  for (const row of elements.messageList.querySelectorAll(".message-row:not(.own)")) state.observer.observe(row);
}

function createMessageElement(message, sentAt) {
  const own = message.senderId === state.user.uid;
  const row = document.createElement("article");
  row.className = `message-row${own ? " own" : ""}`;
  row.dataset.messageId = message.id;

  if (!own) {
    const sender = document.createElement("div");
    sender.className = "message-sender";
    sender.textContent = message.senderName || "Someone";
    row.append(sender);
  }

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  const body = document.createElement("div");
  body.className = "message-text";
  body.textContent = message.text || "";
  bubble.append(body);

  const meta = document.createElement("div");
  meta.className = "message-meta";
  const time = document.createElement("time");
  if (sentAt && !Number.isNaN(sentAt.getTime())) time.dateTime = sentAt.toISOString();
  time.textContent = sentAt && !Number.isNaN(sentAt.getTime()) ? timeFormatter.format(sentAt) : "Sending";
  meta.append(time);

  if (own) {
    const readerCount = Object.keys(state.receipts[message.id] || {}).filter((uid) => uid !== state.user.uid).length;
    const receipt = document.createElement("span");
    receipt.className = `read-status${readerCount ? " seen" : ""}`;
    receipt.title = readerCount ? `Read by ${readerCount} ${readerCount === 1 ? "person" : "people"}` : "No one has read this yet";
    receipt.append(makeCheckIcon());
    if (readerCount) receipt.append(makeCheckIcon());
    receipt.setAttribute("aria-label", readerCount ? `Seen by ${readerCount}` : "Sent");
    meta.append(receipt);
  }
  bubble.append(meta);
  row.append(bubble);
  return row;
}

function makeCheckIcon() {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 16 12");
  icon.setAttribute("aria-hidden", "true");
  icon.classList.add("read-check");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "m1.5 6.2 3.1 3.1L11 2.8M6.2 8.3l1 1 7.3-7");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.5");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  icon.append(path);
  return icon;
}

function markVisibleMessagesRead() {
  const bounds = elements.history.getBoundingClientRect();
  for (const row of elements.messageList.querySelectorAll(".message-row:not(.own)")) {
    const rect = row.getBoundingClientRect();
    const visibleHeight = Math.max(0, Math.min(rect.bottom, bounds.bottom) - Math.max(rect.top, bounds.top));
    if (visibleHeight / Math.max(1, rect.height) >= 0.55) markRead(row.dataset.messageId);
  }
}

async function markRead(messageId) {
  const message = state.messages.find((item) => item.id === messageId);
  if (!message || message.senderId === state.user.uid || state.receipts[messageId]?.[state.user.uid]) return;
  try {
    await set(ref(database, `readReceipts/${messageId}/${state.user.uid}`), serverTimestamp());
  } catch (error) {
    if (error.code !== "PERMISSION_DENIED") showToast(authErrorMessage(error));
  }
}

async function sendMessage(event) {
  event.preventDefault();
  const text = elements.messageInput.value.trim();
  if (!text || !state.user) return;
  elements.sendButton.disabled = true;
  try {
    await push(ref(database, "messages"), {
      senderId: state.user.uid,
      senderName: state.nickname,
      text,
      createdAt: serverTimestamp(),
    });
    elements.messageInput.value = "";
    elements.messageInput.style.height = "auto";
    elements.messageInput.focus();
    requestAnimationFrame(() => scrollToLatest(true));
  } catch (error) {
    showToast(authErrorMessage(error));
  } finally {
    elements.sendButton.disabled = !elements.messageInput.value.trim();
  }
}

function isNearBottom() {
  return elements.history.scrollHeight - elements.history.scrollTop - elements.history.clientHeight < 110;
}

function scrollToLatest(smooth) {
  elements.history.scrollTo({ top: elements.history.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  state.newMessageCount = 0;
  updateJumpButton();
}

function updateJumpButton() {
  const awayFromLatest = !isNearBottom();
  elements.jumpLatest.hidden = !awayFromLatest;
  elements.jumpLatest.querySelector("span").textContent = state.newMessageCount ? `${state.newMessageCount} new message${state.newMessageCount === 1 ? "" : "s"}` : "Latest messages";
}

function updateConnection() {
  const stateName = !navigator.onLine ? "offline" : firebaseConnected ? "online" : "connecting";
  elements.connection.dataset.state = stateName;
  elements.connectionLabel.textContent = stateName === "online" ? "Connected" : stateName === "offline" ? "Offline" : "Connecting";
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => { elements.toast.hidden = true; }, 4800);
}

function authErrorMessage(error) {
  if (error.code === "auth/unauthorized-domain") return `Firebase Authentication does not allow this site. Add ${window.location.hostname} under Firebase Console → Authentication → Settings → Authorized domains.`;
  if (error.code === "auth/operation-not-allowed") return "Turn on Anonymous sign-in in Firebase Authentication settings, then reload.";
  if (error.code === "auth/invalid-api-key" || error.code === "auth/app-not-authorized") return "Firebase rejected the API key for this site. Check the project config and API key restrictions.";
  if (error.code === "auth/configuration-not-found") return "Firebase Authentication is not configured for this project. Enable Anonymous sign-in in Firebase Console.";
  if (error.code === "auth/too-many-requests") return "Firebase temporarily limited new anonymous sign-ins. Try again later.";
  if (error.code === "PERMISSION_DENIED" || error.code === "database/permission-denied") return "Firebase denied access. Deploy the database.rules.json rules and check Anonymous sign-in.";
  if (error.code === "auth/network-request-failed" || !navigator.onLine) return "Connection lost. Check your internet and try again.";
  const code = error.code || error.name || "unknown";
  return `Firebase sign-in failed (${code}). Check the browser console for details.`;
}

