import { initializeApp } from
  "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import { getAuth } from
  "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { getFirestore } from
  "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Firebaseの接続設定

  // For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBXX7JmoaXgmWIDll4KqZDnuVNsbbNS1vs",
  authDomain: "minamiapp.firebaseapp.com",
  projectId: "minamiapp",
  storageBucket: "minamiapp.firebasestorage.app",
  messagingSenderId: "136950882879",
  appId: "1:136950882879:web:a21550897030a4ab278e8a",
  measurementId: "G-VJR5SGEC8L"
};


// Firebaseを初期化
const app = initializeApp(firebaseConfig);

// 認証機能
export const auth = getAuth(app);

// データベース
export const db = getFirestore(app);