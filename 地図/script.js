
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

// ======================================
// 地図の初期化
// ======================================

const map = L.map("map", {
  doubleClickZoom: false
}).setView([38.677, 141.446], 13);

const osmLayer = L.tileLayer(
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  {
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19
  }
);

osmLayer.addTo(map);

// ======================================
// 変数
// ======================================

let selectedLatLng = null;
let markerLayers = [];
let currentUser = null;
let currentUsername = "ユーザー";
let unsubscribeSpots = null;
let placingMode = false;

const form = document.getElementById("form");
const descInput = document.getElementById("desc");
const imageInput = document.getElementById("image");

const saveButton = document.getElementById("save");
const cancelButton = document.getElementById("cancel");

// ======================================
// 画像設定
// ======================================

const MAX_ORIGINAL_SIZE = 5 * 1024 * 1024;
const MAX_COMPRESSED_SIZE = 180 * 1024;

// ======================================
// 画像圧縮
// ======================================

function compressImage(file) {
  return new Promise((resolve, reject) => {

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      reject(new Error("JPEGまたはPNG画像を選択してください。"));
      return;
    }

    if (file.size > MAX_ORIGINAL_SIZE) {
      reject(new Error("画像は5MB以内にしてください。"));
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const img = new Image();

      img.onload = () => {

        const canvas = document.createElement("canvas");

        let width = img.width;
        let height = img.height;

        const maxSize = 1280;

        if (width > maxSize || height > maxSize) {
          const ratio = Math.min(
            maxSize / width,
            maxSize / height
          );

          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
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

              compressedReader.onerror = () => {
                reject(new Error("画像の読み込みに失敗しました。"));
              };

              compressedReader.readAsDataURL(blob);

              return;
            }

            quality -= 0.1;

            if (quality < 0.1) {
              reject(new Error("画像を十分に圧縮できませんでした。"));
              return;
            }

            tryCompress();

          }, "image/jpeg", quality);
        }

        tryCompress();
      };

      img.onerror = () => {
        reject(new Error("画像を読み込めませんでした。"));
      };

      img.src = reader.result;
    };

    reader.onerror = () => {
      reject(new Error("画像の読み込みに失敗しました。"));
    };

    reader.readAsDataURL(file);
  });
}

// ======================================
// 画像選択チェック
// ======================================

imageInput.addEventListener("change", () => {

  const file = imageInput.files[0];

  if (!file) return;

  if (!["image/jpeg", "image/png"].includes(file.type)) {

    alert("JPEGまたはPNG画像を選択してください。");

    imageInput.value = "";

    return;
  }

  if (file.size > MAX_ORIGINAL_SIZE) {

    alert("画像は5MB以内にしてください。");

    imageInput.value = "";

    return;
  }
});

// ======================================
// カテゴリ別アイコン
// ======================================

const iconBase =
  "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/";

const icons = {

  観光: new L.Icon({
    iconUrl: iconBase + "marker-icon-red.png",
    shadowUrl: iconBase + "marker-shadow.png",
    iconSize: [25, 41],
    iconAnchor: [12, 41]
  }),

  食: new L.Icon({
    iconUrl: iconBase + "marker-icon-orange.png",
    shadowUrl: iconBase + "marker-shadow.png",
    iconSize: [25, 41],
    iconAnchor: [12, 41]
  }),

  自然: new L.Icon({
    iconUrl: iconBase + "marker-icon-green.png",
    shadowUrl: iconBase + "marker-shadow.png",
    iconSize: [25, 41],
    iconAnchor: [12, 41]
  }),

  教育: new L.Icon({
    iconUrl: iconBase + "marker-icon-blue.png",
    shadowUrl: iconBase + "marker-shadow.png",
    iconSize: [25, 41],
    iconAnchor: [12, 41]
  }),

  オカルト: new L.Icon({
    iconUrl: iconBase + "marker-icon-violet.png",
    shadowUrl: iconBase + "marker-shadow.png",
    iconSize: [25, 41],
    iconAnchor: [12, 41]
  }),

  default: new L.Icon({
    iconUrl: iconBase + "marker-icon-grey.png",
    shadowUrl: iconBase + "marker-shadow.png",
    iconSize: [25, 41],
    iconAnchor: [12, 41]
  })
};

// ======================================
// HTML表示用の文字変換
// ======================================

function escapeHTML(value) {

  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// ======================================
// ピン追加フォームを開く
// ======================================

function openSpotForm(latlng) {

  if (!currentUser) {
    alert("ログインしてください。");
    return;
  }

  selectedLatLng = latlng;

  form.classList.remove("hidden");
}

// ======================================
// ピン追加モードを終了
// ======================================

function stopPlacingMode() {

  placingMode = false;

  const button = document.getElementById("addPinButton");

  if (button) {
    button.textContent = "📍 ピンを追加";
    button.classList.remove("active");
  }
}

// ======================================
// スマホ・PC対応 ピン追加ボタン
// ======================================

const addPinControl = L.control({
  position: "topleft"
});

addPinControl.onAdd = function () {

  const container = L.DomUtil.create(
    "div",
    "leaflet-bar"
  );

  const button = L.DomUtil.create(
    "button",
    "",
    container
  );

  button.id = "addPinButton";
  button.type = "button";
  button.textContent = "📍 ピンを追加";

  button.style.background = "#ffffff";
  button.style.border = "none";
  button.style.padding = "10px 14px";
  button.style.fontSize = "15px";
  button.style.fontWeight = "bold";
  button.style.color = "#234";
  button.style.cursor = "pointer";
  button.style.borderRadius = "6px";
  button.style.whiteSpace = "nowrap";
  button.style.minHeight = "42px";

  button.addEventListener("click", (event) => {

    event.preventDefault();
    event.stopPropagation();

    if (!currentUser) {
      alert("ログインしてください。");
      return;
    }

    if (form.classList.contains("hidden") === false) {
      return;
    }

    placingMode = true;

    button.textContent = "📍 地図をタップしてください";
    button.classList.add("active");
  });

  L.DomEvent.disableClickPropagation(container);
  L.DomEvent.disableScrollPropagation(container);

  return container;
};

addPinControl.addTo(map);

// ======================================
// 地図タップでピン追加
// ======================================

map.on("click", (e) => {

  if (!placingMode) return;

  stopPlacingMode();

  openSpotForm(e.latlng);
});

// ======================================
// PC用：ダブルクリックでもピン追加
// ======================================

map.on("dblclick", (e) => {

  if (placingMode) return;

  openSpotForm(e.latlng);
});

// ======================================
// ログイン確認・スポット読み込み
// ======================================

onAuthStateChanged(auth, async (user) => {

  if (!user) {

    window.location.href = "../login.html";

    return;
  }

  currentUser = user;

  try {

    const userDoc = await getDoc(
      doc(db, "users", user.uid)
    );

    if (userDoc.exists()) {
      currentUsername = userDoc.data().username || "ユーザー";
    }

    // スポットをリアルタイムで読み込む

    const spotsQuery = query(
      collection(db, "mapSpots"),
      orderBy("createdAt", "desc")
    );

    unsubscribeSpots = onSnapshot(

      spotsQuery,

      (snapshot) => {

        markerLayers.forEach(marker => {
          map.removeLayer(marker);
        });

        markerLayers = [];

        snapshot.forEach(item => {

          createMarker({
            id: item.id,
            ...item.data()
          });

        });

        applyCategoryFilter();
      },

      (error) => {

        console.error("地図読み込みエラー:", error);

        alert("スポットの読み込みに失敗しました。");
      }
    );

  } catch (error) {

    console.error(error);

    alert("ユーザー情報を読み込めませんでした。");
  }
});

// ======================================
// マーカー生成
// ======================================

function createMarker(data) {

  if (typeof data.lat !== "number" || typeof data.lng !== "number") {
    return;
  }

  if (!Array.isArray(data.categories)) {
    return;
  }

  const mainCategory = data.categories[0];

  const icon = icons[mainCategory] || icons.default;

  const marker = L.marker(
    [data.lat, data.lng],
    { icon }
  ).addTo(map);

  const popup = document.createElement("div");

  // おすすめ文

  const desc = document.createElement("p");

  desc.textContent = data.desc || "";

  popup.appendChild(desc);

  // 画像

  if (data.imageData) {

    const image = document.createElement("img");

    image.src = data.imageData;
    image.alt = "スポットの写真";

    image.style.width = "100%";
    image.style.height = "auto";
    image.style.display = "block";
    image.style.borderRadius = "10px";
    image.style.margin = "10px 0";

    popup.appendChild(image);
  }

  // カテゴリ

  const categories = document.createElement("small");

  categories.textContent = data.categories.join(", ");

  popup.appendChild(categories);

  // 自分のピンだけ削除ボタンを表示

  if (currentUser && data.uid === currentUser.uid) {

    const deleteBtn = document.createElement("button");

    deleteBtn.textContent = "このピンを削除";
    deleteBtn.type = "button";

    deleteBtn.style.display = "block";
    deleteBtn.style.width = "100%";
    deleteBtn.style.padding = "10px";
    deleteBtn.style.marginTop = "12px";
    deleteBtn.style.background = "#e76b6b";
    deleteBtn.style.color = "white";
    deleteBtn.style.border = "none";
    deleteBtn.style.borderRadius = "8px";
    deleteBtn.style.fontSize = "16px";

    deleteBtn.addEventListener("click", async () => {

      if (!confirm("このピンを削除しますか？")) {
        return;
      }

      deleteBtn.disabled = true;

      try {

        await deleteDoc(
          doc(db, "mapSpots", data.id)
        );

        marker.closePopup();

      } catch (error) {

        console.error("削除エラー:", error);

        alert("削除できませんでした。");

        deleteBtn.disabled = false;
      }
    });

    popup.appendChild(deleteBtn);
  }

  marker.bindPopup(popup, {
    maxWidth: 360,
    minWidth: 260
  });

  marker.categories = data.categories;
  marker.spotId = data.id;
  marker.uid = data.uid;

  // 自分のピンだけ右クリック・長押しメニューから削除

  marker.on("contextmenu", async () => {

    if (!currentUser || marker.uid !== currentUser.uid) {
      return;
    }

    if (!confirm("このピンを削除しますか？")) {
      return;
    }

    try {

      await deleteDoc(
        doc(db, "mapSpots", marker.spotId)
      );

    } catch (error) {

      console.error("削除エラー:", error);

      alert("削除できませんでした。");
    }
  });

  markerLayers.push(marker);
}

// ======================================
// 決定ボタン
// ======================================

saveButton.onclick = async () => {

  if (!selectedLatLng || !currentUser) {
    return;
  }

  const desc = descInput.value.trim();

  if (!desc) {

    alert("おすすめ文を入力してください。");

    return;
  }

  const categories = [
    ...form.querySelectorAll('input[type="checkbox"]:checked')
  ].map(cb => cb.value);

  if (categories.length === 0) {

    alert("カテゴリを1つ以上選択してください。");

    return;
  }

  let imageData = "";

  if (imageInput.files.length > 0) {

    try {

      imageData = await compressImage(imageInput.files[0]);

    } catch (error) {

      alert(error.message);

      return;
    }
  }

  saveButton.disabled = true;

  try {

    await addDoc(
      collection(db, "mapSpots"),
      {
        uid: currentUser.uid,
        name: currentUsername,
        desc: desc,
        lat: selectedLatLng.lat,
        lng: selectedLatLng.lng,
        categories: categories,
        imageData: imageData,
        createdAt: serverTimestamp()
      }
    );

    resetForm();

  } catch (error) {

    console.error("スポット保存エラー:", error);

    alert(
      "スポットを保存できませんでした。\n" +
      error.code + "\n" +
      error.message
    );

  } finally {

    saveButton.disabled = false;
  }
};

// ======================================
// 戻るボタン
// ======================================

cancelButton.onclick = resetForm;

// ======================================
// フォームリセット
// ======================================

function resetForm() {

  descInput.value = "";

  form.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    cb.checked = false;
  });

  imageInput.value = "";

  form.classList.add("hidden");

  selectedLatLng = null;

  stopPlacingMode();
}

// ======================================
// カテゴリ検索
// ======================================

function applyCategoryFilter() {

  const active = [
    ...document.querySelectorAll("#filter input:checked")
  ].map(cb => cb.value);

  markerLayers.forEach(marker => {

    const visible = marker.categories.some(
      category => active.includes(category)
    );

    if (visible) {

      marker.addTo(map);

    } else {

      map.removeLayer(marker);
    }
  });
}

document.querySelectorAll("#filter input").forEach(cb => {

  cb.onchange = applyCategoryFilter;
});

// ======================================
// 画像選択リセット
// ======================================

const resetImageBtn = document.getElementById("resetImage");

if (resetImageBtn) {

  resetImageBtn.addEventListener("click", () => {

    imageInput.value = "";
  });
}

// ======================================
// 終了時の監視解除
// ======================================

window.addEventListener("beforeunload", () => {

  if (unsubscribeSpots) {
    unsubscribeSpots();
  }
});
