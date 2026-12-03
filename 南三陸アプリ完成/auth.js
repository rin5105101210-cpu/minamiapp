
import { auth } from "./firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// ログイン状態を確認する
export function checkLogin(callback) {
  return onAuthStateChanged(auth, (user) => {
    callback(user);
  });
}
