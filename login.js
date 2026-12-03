
import { auth } from "./firebase.js";

import {
  signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const form = document.getElementById("loginForm");
const message = document.getElementById("message");

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const loginId = document.getElementById("loginId").value.trim().toLowerCase();
  const password = document.getElementById("password").value;

  // ログインIDの形式を確認
  if (!/^[a-z0-9_-]{3,20}$/.test(loginId)) {
    message.textContent =
      "ログインIDは半角英数字・_・- の3〜20文字で入力してください。";
    return;
  }

  try {
    message.textContent = "ログイン中...";

    // Firebase内部用アドレスを生成
    const loginEmail =
      `${loginId}@login.minamisanriku.invalid`;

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
      "ログインできませんでした。IDまたはパスワードを確認してください。";
  }
});
