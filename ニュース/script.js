
import { auth, db } from "../firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// ==============================
// 設定
// ==============================

const ADMIN_PASSWORD = "minamisanriku";

// ==============================
// HTML要素
// ==============================

const adminLogin = document.getElementById("adminLogin");
const adminPanel = document.getElementById("adminPanel");
const loginBtn = document.getElementById("loginBtn");
const logoutBtn = document.getElementById("logoutBtn");
const passwordInput = document.getElementById("adminPassword");

const titleInput = document.getElementById("articleTitle");
const imageInput = document.getElementById("articleImage");
const resetImageBtn = document.getElementById("resetImage");
const videoInput = document.getElementById("articleVideo");
const contentInput = document.getElementById("articleContent");
const addBtn = document.getElementById("addArticle");

const articlesDiv = document.getElementById("articles");

// ==============================
// 状態
// ==============================

let currentUser = null;
let isAdminMode = false;
let isEligibleAdmin = false;
let articles = [];
let unsubscribeArticles = null;


// ==============================
// 管理者確認
// ==============================

async function checkAdmin() {
  if (!currentUser) return false;

  try {
    const adminRef = doc(db, "admins", currentUser.uid);
    const adminSnap = await getDoc(adminRef);

    return adminSnap.exists()
      && adminSnap.data().active === true;

  } catch (error) {
    console.error("管理者確認エラー:", error);
    return false;
  }
}

// ==============================
// 管理者画面の表示
// ==============================


function updateAdminUI() {
  if (isEligibleAdmin && !isAdminMode) {
    adminLogin.style.display = "block";
  } else {
    adminLogin.style.display = "none";
  }

  if (isEligibleAdmin && isAdminMode) {
    adminPanel.style.display = "block";
  } else {
    adminPanel.style.display = "none";
  }

  renderArticles();
}
onAuthStateChanged(auth, async user => {
  currentUser = user;

  isAdminMode = false;
  isEligibleAdmin = false;

  if (unsubscribeArticles) {
    unsubscribeArticles();
    unsubscribeArticles = null;
  }

  if (user) {
    // Firebaseで管理者登録されているか確認
    isEligibleAdmin = await checkAdmin();

    loadArticles();
  } else {
    articles = [];
    renderArticles();
  }

  updateAdminUI();
});

// ==============================
// 管理者ログイン
// ==============================

loginBtn.addEventListener("click", async () => {
  if (!currentUser) {
    alert("ログインしてください");
    return;
  }

  if (passwordInput.value !== ADMIN_PASSWORD) {
    alert("パスワードが違います");
    return;
  }

  const admin = await checkAdmin();

  if (!admin) {
    alert("このアカウントには管理者権限がありません");
    passwordInput.value = "";
    return;
  }

  isAdminMode = true;
  passwordInput.value = "";

  updateAdminUI();

  alert("管理者ログイン成功！");
});

// ==============================
// 管理者ログアウト
// ==============================

logoutBtn.addEventListener("click", () => {
  isAdminMode = false;

  updateAdminUI();

  alert("管理者ログアウトしました");
});

// ==============================
// YouTube URL変換
// ==============================

function convertToEmbed(value) {
  if (!value.trim()) return "";

  try {
    const url = new URL(value);

    if (url.protocol !== "https:") return "";

    let videoId = "";

    if (
      url.hostname === "youtube.com" ||
      url.hostname === "www.youtube.com" ||
      url.hostname === "m.youtube.com"
    ) {
      if (url.pathname === "/watch") {
        videoId = url.searchParams.get("v") || "";
      }
    }

    if (
      url.hostname === "youtu.be" ||
      url.hostname === "www.youtu.be"
    ) {
      videoId = url.pathname.slice(1).split("/")[0];
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return "";
    }

    return `https://www.youtube.com/embed/${videoId}`;

  } catch (error) {
    return "";
  }
}
// ==============================
// 画像圧縮・選択・リセット
// ==============================

const MAX_ORIGINAL_SIZE = 5 * 1024 * 1024;
const MAX_COMPRESSED_SIZE = 180 * 1024;

imageInput.addEventListener("change", () => {
  const file = imageInput.files[0];

  if (!file) return;

  if (!["image/jpeg", "image/png"].includes(file.type)) {
    alert("JPEGまたはPNG画像を選択してください");
    imageInput.value = "";
    return;
  }

  if (file.size > MAX_ORIGINAL_SIZE) {
    alert("画像は5MB以下にしてください");
    imageInput.value = "";
    return;
  }
});

resetImageBtn.addEventListener("click", () => {
  imageInput.value = "";
  alert("画像の選択を取り消しました");
});

// 画像を圧縮してBase64に変換
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const image = new Image();

      image.onload = async () => {
        try {
          const canvas = document.createElement("canvas");

          let width = image.width;
          let height = image.height;

          const maxSize = 1280;

          if (width > maxSize || height > maxSize) {
            const scale = maxSize / Math.max(width, height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }

          canvas.width = width;
          canvas.height = height;

          const context = canvas.getContext("2d");
          context.drawImage(image, 0, 0, width, height);

          let quality = 0.8;
          let blob = null;

          while (quality >= 0.3) {
            blob = await new Promise(resolveBlob => {
              canvas.toBlob(
                resolveBlob,
                "image/jpeg",
                quality
              );
            });

            if (blob && blob.size <= MAX_COMPRESSED_SIZE) {
              break;
            }

            quality -= 0.1;
          }

          if (!blob || blob.size > MAX_COMPRESSED_SIZE) {
            reject(new Error("画像を十分に圧縮できませんでした。別の画像を選んでください"));
            return;
          }

          const resultReader = new FileReader();

          resultReader.onload = () => resolve(resultReader.result);
          resultReader.onerror = () => reject(new Error("画像の読み込みに失敗しました"));

          resultReader.readAsDataURL(blob);

        } catch (error) {
          reject(error);
        }
      };

      image.onerror = () => reject(new Error("画像を読み込めませんでした"));
      image.src = reader.result;
    };

    reader.onerror = () => reject(new Error("ファイルを読み込めませんでした"));
    reader.readAsDataURL(file);
  });
}

// ==============================
// 記事追加
// ==============================

addBtn.addEventListener("click", async () => {
  if (!isAdminMode || !currentUser) {
    alert("管理者ログインが必要です");
    return;
  }

  const title = titleInput.value.trim();
  const content = contentInput.value.trim();
  const videoURL = videoInput.value.trim();
let imageData = "";

if (imageInput.files.length > 0) {
  try {
    imageData = await compressImage(imageInput.files[0]);
  } catch (error) {
    alert(error.message);
    return;
  }
}
  if (!title || !content) {
    alert("タイトルと本文を入力してください");
    return;
  }

  if (title.length > 100 || content.length > 10000) {
    alert("タイトルまたは本文が長すぎます");
    return;
  }

  const video = convertToEmbed(videoURL);

  if (videoURL && !video) {
    alert("正しいYouTube URLを入力してください");
    return;
  }

  try {
    await addDoc(collection(db, "articles"), {
      uid: currentUser.uid,
      title: title,
      content: content,
      video: video,
      imageData: imageData,
      date: new Date().toLocaleDateString("ja-JP"),
      createdAt: serverTimestamp()
    });

    titleInput.value = "";
    imageInput.value = "";
    videoInput.value = "";
    contentInput.value = "";

    alert("記事を追加しました！");

  } catch (error) {
    console.error("記事追加エラー:", error);
    alert("記事を追加できませんでした。Firebaseの設定を確認してください。");
  }
});

// ==============================
// 記事削除
// ==============================

async function deleteArticle(articleId) {
  if (!isAdminMode || !currentUser) {
    alert("管理者ログインが必要です");
    return;
  }

  if (!confirm("この記事を削除しますか？")) {
    return;
  }

  try {
    // 削除前にも管理者権限を確認
    const admin = await checkAdmin();

    if (!admin) {
      isAdminMode = false;
      updateAdminUI();
      alert("管理者権限が確認できませんでした");
      return;
    }

    await deleteDoc(doc(db, "articles", articleId));

    alert("記事を削除しました");

  } catch (error) {
    console.error("記事削除エラー:", error);
    alert("記事を削除できませんでした");
  }
}

// ==============================
// 記事表示
// ==============================

function renderArticles() {
  articlesDiv.innerHTML = "";

  articles.forEach(article => {
    const div = document.createElement("div");
    div.className = "article";

    // 動画
    if (article.video) {
      const wrapper = document.createElement("div");
      wrapper.className = "video-wrapper";

      const iframe = document.createElement("iframe");
      iframe.src = article.video;
      iframe.title = article.title;
      iframe.allowFullscreen = true;
      iframe.loading = "lazay";

      wrapper.appendChild(iframe);
      div.appendChild(wrapper);
    }
// 画像
if (article.imageData) {
  const image = document.createElement("img");

  image.src = article.imageData;
  image.alt = article.title || "記事の画像";
  image.className = "article-image";

  div.appendChild(image);
}
    // タイトル
    const heading = document.createElement("h3");
    heading.textContent = article.title || "";
    div.appendChild(heading);

    // 日付
    const date = document.createElement("small");
    date.textContent = article.date || "";
    div.appendChild(date);

    // 本文
    const paragraph = document.createElement("p");
    paragraph.textContent = article.content || "";
    div.appendChild(paragraph);

    // 管理者だけ削除ボタンを表示
    if (isAdminMode) {
      const deleteBtn = document.createElement("button");
      deleteBtn.textContent = "削除";

      deleteBtn.addEventListener("click", () => {
        deleteArticle(article.id);
      });

      div.appendChild(deleteBtn);
    }

    articlesDiv.appendChild(div);
  });
}

// ==============================
// Firebaseから記事を読み込む
// ==============================

function loadArticles() {
  const articlesQuery = query(
    collection(db, "articles"),
    orderBy("createdAt", "desc")
  );

  unsubscribeArticles = onSnapshot(
    articlesQuery,

    snapshot => {
      articles = snapshot.docs.map(document => ({
        id: document.id,
        ...document.data()
      }));

      renderArticles();
    },

    error => {
      console.error("記事読み込みエラー:", error);
      alert("記事を読み込めませんでした");
    }
  );
}

