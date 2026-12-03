
import { auth, db } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  deleteUser
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  doc,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const form = document.getElementById("registerForm");
const message = document.getElementById("message");

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const username = document.getElementById("username").value.trim();
  const loginId = document.getElementById("loginId").value.trim().toLowerCase();
  const password = document.getElementById("password").value;
  const bio = document.getElementById("bio").value.trim();

  if (!username) {
    message.textContent = "ユーザー名を入力してください。";
    return;
  }

  if (!/^[a-z0-9_-]{3,20}$/.test(loginId)) {
    message.textContent =
      "IDは半角英数字・_・- の3〜20文字で入力してください。";
    return;
  }

  if (password.length < 6) {
    message.textContent = "パスワードは6文字以上にしてください。";
    return;
  }

  let newUser = null;

  try {
    message.textContent = "登録中...";

    // Firebase Authentication用の内部アドレス
    const internalEmail = `${loginId}@login.minamisanriku.invalid`;

    // アカウント作成
    const result = await createUserWithEmailAndPassword(
      auth,
      internalEmail,
      password
    );

    newUser = result.user;

    const uid = result.user.uid;
    const loginIdRef = doc(db, "loginIds", loginId);
    const userRef = doc(db, "users", uid);

    // ID予約とプロフィール作成をまとめて実行
    await runTransaction(db, async (transaction) => {
      const loginIdDoc = await transaction.get(loginIdRef);

      // すでに使われているIDなら中止
      if (loginIdDoc.exists()) {
        throw new Error("ID_ALREADY_USED");
      }

      // IDを予約
      transaction.set(loginIdRef, {
        uid: uid,
        createdAt: serverTimestamp()
      });

      // プロフィールを作成
      transaction.set(userRef, {
        loginId: loginId,
        username: username,
        bio: bio,
        createdAt: serverTimestamp()
      });
    });

    message.textContent = "登録が完了しました！";

    window.location.href = "index.html";

  } catch (error) {
    console.error(error);

    // 登録に失敗した場合、作成した認証アカウントを削除
    if (newUser) {
      try {
        await deleteUser(newUser);
      } catch (deleteError) {
        console.error("アカウントの後処理に失敗しました", deleteError);
      }
    }

    if (error.message === "ID_ALREADY_USED") {
      message.textContent =
        "このIDは既に使われています。別のIDにしてください。";
    } else if (error.code === "auth/email-already-in-use") {
      message.textContent =
        "このIDは既に使われています。別のIDにしてください。";
    } else if (error.code === "auth/weak-password") {
      message.textContent =
        "パスワードは6文字以上にしてください。";
    } else if (error.code === "permission-denied") {
      message.textContent =
        "登録権限を確認できませんでした。Firestoreルールを確認してください。";
    } else {
      message.textContent =
        "登録に失敗しました。もう一度お試しください。";
    }
  }
});
