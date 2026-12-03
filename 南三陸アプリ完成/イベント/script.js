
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
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

document.addEventListener("DOMContentLoaded", () => {

  const main = document.querySelector("main");
  const addBtn = document.getElementById("addBtn");
  const imageInput = document.getElementById("image");
  const clearImageBtn = document.getElementById("clearImage");
  const imagePreview = document.getElementById("imagePreview");
  const imageMessage = document.getElementById("imageMessage");

  const MAX_ORIGINAL_SIZE = 5 * 1024 * 1024;
  const MAX_COMPRESSED_SIZE = 180 * 1024;

  // 画像を圧縮する
  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        const img = new Image();

        img.onload = () => {
          const canvas = document.createElement("canvas");

          let width = img.width;
          let height = img.height;

          const maxSize = 1280;

          if (width > maxSize || height > maxSize) {
            const scale = maxSize / Math.max(width, height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }

          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);

          let quality = 0.7;

          function tryCompress() {
            canvas.toBlob(blob => {
              if (!blob) {
                reject(new Error("画像の圧縮に失敗しました。"));
                return;
              }

              if (blob.size <= MAX_COMPRESSED_SIZE) {
                const compressedReader = new FileReader();

                compressedReader.onload = () => {
                  resolve(compressedReader.result);
                };

                compressedReader.onerror = reject;
                compressedReader.readAsDataURL(blob);
                return;
              }

              if (quality > 0.2) {
                quality -= 0.1;
                tryCompress();
              } else {
                reject(new Error("写真を180KB以下に圧縮できませんでした。別の写真を選んでください。"));
              }
            }, "image/jpeg", quality);
          }

          tryCompress();
        };

        img.onerror = () => reject(new Error("画像を読み込めませんでした。"));
        img.src = reader.result;
      };

      reader.onerror = () => reject(new Error("画像の読み込みに失敗しました。"));
      reader.readAsDataURL(file);
    });
  }

  const calendarEl = document.getElementById("calendar");
  const currentMonthEl = document.getElementById("currentMonth");
  const tagSearch = document.getElementById("tagSearch");

  let currentUser = null;
  let currentUsername = "ユーザー";
  let events = [];
  let unsubscribeEvents = null;

  const today = new Date();
  let calendarYear = today.getFullYear();
  let calendarMonth = today.getMonth();

  // 写真を選択したとき
  imageInput.addEventListener("change", () => {
    const file = imageInput.files[0];

    imagePreview.style.display = "none";
    imagePreview.src = "";
    imageMessage.textContent = "写真は5MBまで選択できます。";

    if (!file) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      alert("JPEGまたはPNG画像を選択してください。");
      imageInput.value = "";
      return;
    }

    if (file.size > MAX_ORIGINAL_SIZE) {
      alert("写真は5MB以下にしてください。");
      imageInput.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      imagePreview.src = reader.result;
      imagePreview.style.display = "block";
    };

    reader.readAsDataURL(file);
  });

  // 画像選択を取り消す
  clearImageBtn.onclick = () => {
    imageInput.value = "";
    imagePreview.src = "";
    imagePreview.style.display = "none";
    imageMessage.textContent = "写真は5MBまで選択できます。";
  };

  // HTMLに安全に文字を表示する
  function createTextElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = text || "";
    return element;
  }

  // 投稿者のプロフィールリンクを作成
  function createProfileLink(name, uid) {
    const link = document.createElement("a");

    link.textContent = name || "ユーザー";
    link.className = "profile-link";

    if (uid) {
      link.href = `../mypage.html?uid=${encodeURIComponent(uid)}`;
    } else {
      link.removeAttribute("href");
    }

    return link;
  }

  // カレンダー作成
  function createCalendar() {
    calendarEl.innerHTML = "";

    currentMonthEl.textContent =
      `${calendarYear}年 ${calendarMonth + 1}月`;

    const weekdays = ["日", "月", "火", "水", "木", "金", "土"];

    weekdays.forEach(day => {
      calendarEl.appendChild(
        createTextElement("div", "weekday", day)
      );
    });

    const firstDay = new Date(
      calendarYear, calendarMonth, 1
    ).getDay();

    const lastDate = new Date(
      calendarYear, calendarMonth + 1, 0
    ).getDate();

    for (let i = 0; i < firstDay; i++) {
      const empty = document.createElement("div");
      empty.className = "day empty";
      calendarEl.appendChild(empty);
    }

    for (let i = 1; i <= lastDate; i++) {
      const dayElement = document.createElement("div");
      dayElement.className = "day";

      const dateLabel = createTextElement("strong", "", i);
      dayElement.appendChild(dateLabel);

      if (
        i === today.getDate() &&
        calendarMonth === today.getMonth() &&
        calendarYear === today.getFullYear()
      ) {
        dayElement.classList.add("today");
      }

      events.forEach(event => {
        if (!event.date) return;

        const eventDate = new Date(event.date + "T00:00:00");

        if (
          eventDate.getFullYear() === calendarYear &&
          eventDate.getMonth() === calendarMonth &&
          eventDate.getDate() === i
        ) {
          const mini = createTextElement(
            "div",
            "event-mini",
            event.title
          );

          dayElement.appendChild(mini);
        }
      });

      calendarEl.appendChild(dayElement);
    }
  }

  // 前月
  document.getElementById("prevMonth").onclick = () => {
    calendarMonth--;

    if (calendarMonth < 0) {
      calendarMonth = 11;
      calendarYear--;
    }

    createCalendar();
  };

  // 翌月
  document.getElementById("nextMonth").onclick = () => {
    calendarMonth++;

    if (calendarMonth > 11) {
      calendarMonth = 0;
      calendarYear++;
    }

    createCalendar();
  };

  // イベント一覧表示
  function render() {
    document.querySelectorAll(".event-card").forEach(card => {
      card.remove();
    });

    events.forEach(event => {
      const card = document.createElement("section");
      card.className = "event-card";

      // イベントタイトル
      card.appendChild(
        createTextElement("h3", "", event.title)
      );

      // 投稿者名（クリックでマイページへ）
      const authorArea = document.createElement("p");
      authorArea.className = "event-author";

      const authorLabel = document.createElement("span");
      authorLabel.textContent = "投稿者：";

      const authorLink = createProfileLink(
        event.ownerName || "ユーザー",
        event.uid
      );

      authorArea.appendChild(authorLabel);
      authorArea.appendChild(authorLink);
      card.appendChild(authorArea);

      // イベント画像
      if (event.imageData) {
        const image = document.createElement("img");
        image.src = event.imageData;
        image.alt = "イベント写真";
        image.className = "event-image";
        card.appendChild(image);
      }

      // 日付
      card.appendChild(
        createTextElement("p", "", "📅 " + (event.date || ""))
      );

      // 場所
      card.appendChild(
        createTextElement("p", "", "📍 " + (event.place || ""))
      );

      // 説明
      card.appendChild(
        createTextElement("p", "", event.description || "")
      );

      // 主催者・連絡先
      const organizerBox = createTextElement(
        "div",
        "organizer-box",
        (event.organizer || "") + "\n" + (event.contact || "")
      );

      card.appendChild(organizerBox);

      // ハッシュタグ
      const tagArea = document.createElement("div");

      (event.tags || []).forEach(tag => {
        const tagElement = createTextElement(
          "span",
          "tag-item",
          "#" + tag
        );

        tagElement.dataset.tag = tag;
        tagElement.onclick = () => filter(tag);

        tagArea.appendChild(tagElement);
      });

      card.appendChild(tagArea);

      // 参加フォーム
      if (event.formLink) {
        try {
          const url = new URL(event.formLink);

          if (url.protocol === "https:" || url.protocol === "http:") {
            const link = document.createElement("a");

            link.href = url.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.className = "join-btn";
            link.textContent = "参加する";

            card.appendChild(link);
          }
        } catch (error) {
          console.warn("参加フォームURLが不正です。");
        }
      }

      // 自分が登録したイベントだけ削除できる
      if (event.uid === currentUser.uid) {
        const deleteBtn = document.createElement("button");

        deleteBtn.textContent = "削除";
        deleteBtn.className = "delete-btn";

        deleteBtn.onclick = async () => {
          if (!confirm("このイベントを削除する？")) return;

          try {
            await deleteDoc(doc(db, "events", event.id));
          } catch (error) {
            console.error("削除エラー:", error);
            alert("削除できませんでした。");
          }
        };

        card.appendChild(deleteBtn);
      }

      main.appendChild(card);
    });

    applyTagFilter();
    createCalendar();
  }

  // ハッシュタグ検索
  function filter(tag) {
    tagSearch.value = tag === "all" ? "" : "#" + tag;
    applyTagFilter();
  }

  function applyTagFilter() {
    const keyword = tagSearch.value
      .replace(/^#/, "")
      .trim()
      .toLowerCase();

    document.querySelectorAll(".event-card").forEach((card, index) => {
      const tags = (events[index]?.tags || [])
        .map(tag => tag.toLowerCase());

      const matched = !keyword ||
        tags.some(tag => tag.includes(keyword));

      card.style.display = matched ? "block" : "none";
    });
  }

  tagSearch.addEventListener("input", applyTagFilter);

  document.querySelector('[data-tag="all"]').onclick = () => {
    filter("all");
  };

  // ログイン確認
  onAuthStateChanged(auth, async user => {
    if (!user) {
      window.location.href = "../login.html";
      return;
    }

    currentUser = user;

    try {
      const userDoc = await getDoc(doc(db, "users", user.uid));

      if (userDoc.exists()) {
        currentUsername =
          userDoc.data().username || "ユーザー";
      }

      // Firestoreからイベントをリアルタイム取得
      const eventsQuery = query(
        collection(db, "events"),
        orderBy("createdAt", "desc")
      );

      unsubscribeEvents = onSnapshot(
        eventsQuery,
        snapshot => {
          events = snapshot.docs.map(item => ({
            id: item.id,
            ...item.data()
          }));

          render();
        },
        error => {
          console.error("イベント読み込みエラー:", error);
          alert("イベントの読み込みに失敗しました。");
        }
      );

    } catch (error) {
      console.error(error);
      alert("ユーザー情報を読み込めませんでした。");
    }
  });

  // イベント追加
  addBtn.onclick = async () => {
    if (!currentUser) {
      alert("ログインしてください。");
      return;
    }

    const title = document.getElementById("title").value.trim();
    const date = document.getElementById("date").value;
    const place = document.getElementById("place").value.trim();
    const organizer = document.getElementById("organizer").value.trim();
    const contact = document.getElementById("contact").value.trim();
    const description =
      document.getElementById("description").value.trim();
    const tags = document.getElementById("tags").value;
    const formLink = document.getElementById("formLink").value.trim();

    if (!title || !date || !place || !organizer || !contact) {
      alert("必須項目を入力してください！");
      return;
    }

    let imageData = "";

    if (imageInput.files[0]) {
      try {
        imageData = await compressImage(imageInput.files[0]);
      } catch (error) {
        alert(error.message);
        return;
      }
    }

    const tagList = Array.from(
      tags.matchAll(/#([^#\s,]+)/g),
      match => match[1]
    );

    addBtn.disabled = true;

    try {
      await addDoc(collection(db, "events"), {
        uid: currentUser.uid,
        ownerName: currentUsername,
        title,
        date,
        place,
        organizer,
        contact,
        description,
        tags: tagList,
        formLink,
        imageData,
        createdAt: serverTimestamp()
      });

      // 入力欄をリセット
      [
        "title", "date", "place", "organizer",
        "contact", "description", "tags",
        "image", "formLink"
      ].forEach(id => {
        document.getElementById(id).value = "";
      });

      imagePreview.src = "";
      imagePreview.style.display = "none";
      imageMessage.textContent = "写真は5MBまで選択できます。";

      alert("イベントを追加しました！");

    } catch (error) {
      console.error("イベント保存エラー:", error);

      alert(
        "イベントを追加できませんでした。\n" +
        error.code + "\n" +
        error.message
      );

    } finally {
      addBtn.disabled = false;
    }
  };

  createCalendar();

  window.addEventListener("beforeunload", () => {
    if (unsubscribeEvents) unsubscribeEvents();
  });

});
