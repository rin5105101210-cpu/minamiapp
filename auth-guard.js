
import { auth } from "./firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// ログイン状態を確認
onAuthStateChanged(auth, (user) => {
  if (!user) {
    // ログインしていなければログイン画面へ
    window.location.href = "../login.html";
  }
});
