
import { auth } from "./firebase.js";

import {
  signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const form = document.getElementById("loginForm");
const message = document.getElementById("message");

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const loginId = document.getElementById("loginId").value.trim();
  const password = document.getElementById("password").value;

  try {
    message.textContent = "ログイン中...";

    let loginEmail;

    // @ が含まれていれば既存ユーザーのメールアドレス
    if (loginId.includes("@")) {
      loginEmail = loginId;
    } else {
      // 新規ユーザーのIDから内部用アドレスを生成
      const normalizedId = loginId.toLowerCase();

      if (!/^[a-z0-9_-]{3,20}$/.test(normalizedId)) {
        message.textContent = "IDまたはパスワードを確認してください。";
        return;
      }

      loginEmail = `${normalizedId}@login.minamisanriku.invalid`;
    }

    await signInWithEmailAndPassword(
      auth,
      loginEmail,
      password
    );

    message.textContent = "ログイン成功！";

    window.location.href = "index.html";

  } catch (error) {
    console.error(error);

    message.textContent =
      "ログインできませんでした。IDまたはメールアドレスとパスワードを確認してください。";
  }
});
