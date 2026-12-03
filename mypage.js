
import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  doc,
  getDoc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// HTML要素
const username = document.getElementById("username");
const email = document.getElementById("email");
const bio = document.getElementById("bio");
const message = document.getElementById("message");

const editProfileBtn = document.getElementById("editProfileBtn");
const editForm = document.getElementById("editForm");
const editUsername = document.getElementById("editUsername");
const editBio = document.getElementById("editBio");

const saveProfileBtn = document.getElementById("saveProfileBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const logoutBtn = document.getElementById("logoutBtn");

const accountInfo = email.closest(".info-group");

let currentUser = null;
let currentUsername = "";
let currentBio = "";
let isOwnPage = false;

// URLを含む自己紹介を表示する
function displayBio(text) {
  bio.replaceChildren();

  const urlPattern = /https?:\/\/[^\s]+/g;
  let lastIndex = 0;

  for (const match of text.matchAll(urlPattern)) {
    const url = match[0];
    const index = match.index;

    bio.appendChild(
      document.createTextNode(text.slice(lastIndex, index))
    );

    const link = document.createElement("a");
    link.href = url;
    link.textContent = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";

    bio.appendChild(link);

    lastIndex = index + url.length;
  }

  bio.appendChild(
    document.createTextNode(text.slice(lastIndex))
  );
}

// アカウント情報のラベルを変更する
function setAccountLabel(label) {
  if (!accountInfo) return;

  const labelElement = accountInfo.querySelector("label");

  if (labelElement) {
    labelElement.textContent = label;
  }
}

// 表示するプロフィールを読み込む
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  currentUser = user;

  const params = new URLSearchParams(window.location.search);
  const targetUid = params.get("uid") || user.uid;

  isOwnPage = targetUid === user.uid;

  try {
    const userDoc = await getDoc(
      doc(db, "users", targetUid)
    );

    if (!userDoc.exists()) {
      username.textContent = "プロフィールが見つかりません";
      displayBio("このユーザーのプロフィールはありません。");

      if (accountInfo) accountInfo.hidden = true;

      editProfileBtn.hidden = true;
      editForm.hidden = true;
      logoutBtn.hidden = true;
      return;
    }

    const data = userDoc.data();

    currentUsername = data.username || "未設定";
    currentBio = data.bio || "";

    username.textContent = currentUsername;
    displayBio(currentBio || "未設定");

    // 自分のページの場合
    if (isOwnPage) {
      if (data.loginId) {
        // 新規登録ユーザー：ログインIDを表示
        setAccountLabel("ログインID");
        email.textContent = data.loginId;
      } else {
        // 既存ユーザー：従来のメールアドレスを表示
        setAccountLabel("メールアドレス");
        email.textContent = user.email || "未設定";
      }

      if (accountInfo) accountInfo.hidden = false;

      editUsername.value = currentUsername;
      editBio.value = currentBio;

      editProfileBtn.hidden = false;
      logoutBtn.hidden = false;

    } else {
      // 他人のページの場合
      if (accountInfo) accountInfo.hidden = true;

      editProfileBtn.hidden = true;
      editForm.hidden = true;
      logoutBtn.hidden = true;

      document.querySelector(".profile-header h1").textContent =
        "プロフィール";

      document.querySelector(".description").textContent =
        "ユーザーのプロフィール";
    }

  } catch (error) {
    console.error(error);

    message.textContent =
      "プロフィールを読み込めませんでした。";
  }
});

// 編集画面を開く
editProfileBtn.addEventListener("click", () => {
  if (!isOwnPage) return;

  editForm.hidden = false;
  editProfileBtn.hidden = true;
  message.textContent = "";
});

// 編集画面を閉じる
cancelEditBtn.addEventListener("click", () => {
  editForm.hidden = true;
  editProfileBtn.hidden = false;

  message.textContent = "";

  editUsername.value = currentUsername;
  editBio.value = currentBio;
});

// プロフィール保存
saveProfileBtn.addEventListener("click", async () => {
  if (!currentUser || !isOwnPage) return;

  const newUsername = editUsername.value.trim();
  const newBio = editBio.value.trim();

  if (!newUsername) {
    message.textContent = "ユーザー名を入力してください。";
    return;
  }

  if (newUsername.length > 30) {
    message.textContent = "ユーザー名は30文字以内にしてください。";
    return;
  }

  if (newBio.length > 1000) {
    message.textContent = "自己紹介は1000文字以内にしてください。";
    return;
  }

  saveProfileBtn.disabled = true;
  message.textContent = "保存中...";

  try {
    await updateDoc(
      doc(db, "users", currentUser.uid),
      {
        username: newUsername,
        bio: newBio
      }
    );

    currentUsername = newUsername;
    currentBio = newBio;

    username.textContent = newUsername;
    displayBio(newBio || "未設定");

    editForm.hidden = true;
    editProfileBtn.hidden = false;

    message.textContent = "プロフィールを更新しました！";

  } catch (error) {
    console.error(error);

    message.textContent =
      "保存できませんでした。もう一度お試しください。";

  } finally {
    saveProfileBtn.disabled = false;
  }
});

// ログアウト
logoutBtn.addEventListener("click", async () => {
  if (!isOwnPage) return;

  try {
    await signOut(auth);
    window.location.href = "login.html";

  } catch (error) {
    console.error(error);

    message.textContent = "ログアウトに失敗しました。";
  }
});
