
import { auth, db } from "../firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  collection,
  addDoc,
  getDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  deleteDoc,
  updateDoc,
  arrayUnion,
  serverTimestamp,
  Timestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const postBtn = document.getElementById("postBtn");
const usernameInput = document.getElementById("username");
const messageInput = document.getElementById("message");
const posts = document.getElementById("posts");

let currentUser = null;
let currentUsername = "ユーザー";
let unsubscribePosts = null;

// 日時フォーマット
function formatDate(date) {
  if (!date) return "";

  const d = date.toDate ? date.toDate() : new Date(date);

  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");

  return `${y}/${m}/${day} ${h}:${min}`;
}

// プロフィールへのリンクを作成
function createProfileLink(name, uid) {
  const link = document.createElement("a");

  link.textContent = name || "ユーザー";

  if (uid) {
    link.href = `../mypage.html?uid=${encodeURIComponent(uid)}`;
    link.className = "profile-link";
  } else {
    // UIDがない過去の投稿はリンクにしない
    link.removeAttribute("href");
  }

  return link;
}

// ログイン状態とプロフィールを取得
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "../login.html";
    return;
  }

  currentUser = user;

  try {
    const userDoc = await getDoc(doc(db, "users", user.uid));

    if (userDoc.exists()) {
      currentUsername = userDoc.data().username || "ユーザー";
    }

    usernameInput.value = currentUsername;
    usernameInput.readOnly = true;

    // 投稿一覧をリアルタイムで読み込む
    const postsQuery = query(
      collection(db, "posts"),
      orderBy("date", "desc")
    );

    unsubscribePosts = onSnapshot(postsQuery, (snapshot) => {
      const postData = snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data()
      }));

      renderPosts(postData);
    }, (error) => {
      console.error(error);
      alert("投稿の読み込みに失敗しました。");
    });

  } catch (error) {
    console.error(error);
    alert("プロフィールを読み込めませんでした。");
  }
});

// 投稿一覧の表示
function renderPosts(postData) {
  posts.innerHTML = "";

  postData.forEach((post) => {
    const li = document.createElement("li");
    li.className = "post";

    // 投稿者名
    const nameP = document.createElement("p");
    nameP.className = "name";
    nameP.appendChild(
      createProfileLink(post.name, post.uid)
    );

    // 投稿日時
    const dateP = document.createElement("p");
    dateP.className = "post-date";
    dateP.textContent = formatDate(post.date);

    // 投稿本文
    const textP = document.createElement("p");
    textP.className = "text";
    textP.textContent = post.text || "";

    const btnArea = document.createElement("div");
    btnArea.style.marginTop = "6px";

    // 返信ボタン
    const replyBtn = document.createElement("button");
    replyBtn.textContent = "返信";

    // 自分の投稿だけ削除ボタンを表示
    if (currentUser && post.uid === currentUser.uid) {
      const deleteBtn = document.createElement("button");
      deleteBtn.textContent = "削除";
      deleteBtn.style.marginLeft = "6px";

      deleteBtn.addEventListener("click", async () => {
        if (!confirm("この投稿を削除しますか？")) return;

        try {
          await deleteDoc(doc(db, "posts", post.id));
        } catch (error) {
          console.error(error);
          alert("削除できませんでした。");
        }
      });

      btnArea.appendChild(deleteBtn);
    }

    btnArea.appendChild(replyBtn);

    // 返信入力エリア
    const replyArea = document.createElement("div");
    replyArea.className = "reply-area";

    replyBtn.addEventListener("click", () => {
      if (replyArea.innerHTML !== "") return;

      const replyInput = document.createElement("input");
      replyInput.placeholder = "返信を書く…";
      replyInput.style.width = "100%";

      const replySendBtn = document.createElement("button");
      replySendBtn.textContent = "送信";

      replySendBtn.addEventListener("click", async () => {
        const replyText = replyInput.value.trim();

        if (!replyText) return;

        try {
          await updateDoc(doc(db, "posts", post.id), {
            replies: arrayUnion({
              uid: currentUser.uid,
              name: currentUsername,
              text: replyText,
              date: Timestamp.now()
            })
          });

          replyInput.value = "";
          replyArea.innerHTML = "";

        } catch (error) {
          console.error(error);
          alert("返信を送信できませんでした。");
        }
      });

      replyArea.appendChild(replyInput);
      replyArea.appendChild(replySendBtn);
    });

    // 返信一覧
    const replyList = document.createElement("ul");
    replyList.className = "reply-list";

    (post.replies || []).forEach((reply) => {
      const r = document.createElement("li");
      r.className = "reply-item";

      // 返信者名
      const replyName = document.createElement("p");
      replyName.className = "reply-name";
      replyName.appendChild(
        createProfileLink(reply.name, reply.uid)
      );

      // 返信本文
      const replyText = document.createElement("p");
      replyText.className = "reply-text";
      replyText.textContent = `↳ ${reply.text || ""}`;

      // 返信日時
      const replyDate = document.createElement("small");
      replyDate.className = "reply-date";
      replyDate.textContent = formatDate(reply.date);

      r.appendChild(replyName);
      r.appendChild(replyText);
      r.appendChild(replyDate);

      replyList.appendChild(r);
    });

    li.appendChild(nameP);
    li.appendChild(dateP);
    li.appendChild(textP);
    li.appendChild(btnArea);
    li.appendChild(replyArea);
    li.appendChild(replyList);

    posts.appendChild(li);
  });
}

// 新しい投稿
postBtn.addEventListener("click", async () => {
  if (!currentUser) {
    alert("ログインしてください。");
    return;
  }

  const text = messageInput.value.trim();

  if (!text) {
    alert("メッセージを入力してね！");
    return;
  }

  postBtn.disabled = true;

  try {
    await addDoc(collection(db, "posts"), {
      uid: currentUser.uid,
      name: currentUsername,
      text: text,
      date: serverTimestamp(),
      replies: []
    });

    messageInput.value = "";

  } catch (error) {
    console.error("投稿エラー:", error);

    alert(
      "投稿できませんでした。\n" +
      "エラーコード: " + error.code + "\n" +
      "内容: " + error.message
    );

  } finally {
    postBtn.disabled = false;
  }
});

// ページを離れるときに監視を解除
window.addEventListener("beforeunload", () => {
  if (unsubscribePosts) unsubscribePosts();
});
