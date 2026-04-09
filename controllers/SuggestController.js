// controllers/SuggestController.js — Đề xuất địa điểm (member)
import { SuggestionModel } from "../models/SuggestionModel.js";
import { NotificationModel } from "../models/NotificationModel.js";
import { UserModel } from "../models/UserModel.js";
import { renderView } from "../views/ViewEngine.js";
import { Toast } from "../views/components/Toast.js";
import { router } from "./Router.js";
import { HELP_TYPES, URGENCY } from "../models/LocationModel.js";

export const SuggestController = {
  async show({ user, userData }) {
    renderView("suggest-form", { userData, helpTypes: HELP_TYPES, urgency: URGENCY });
    await _nextTick();
    _initMapPicker();
    _initSuggestForm(user, userData);
  },
};

let pickerMap = null, pickerMarker = null;

function _initMapPicker() {
  const el = document.getElementById("map-picker");
  if (!el) return;
  if (pickerMap) {
    try { pickerMap.off(); pickerMap.remove(); } catch(e) {}
    pickerMap = null; pickerMarker = null;
  }
  pickerMap = L.map("map-picker", { center: [10.7769, 106.7009], zoom: 12 });
  L.tileLayer("https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
    subdomains: ["mt0","mt1","mt2","mt3"],
    attribution: '&copy; <a href="https://www.google.com/maps">Google Maps</a>',
    maxZoom: 20,
  }).addTo(pickerMap);

  pickerMap.on("click", e => {
    _placeMarker(e.latlng.lat, e.latlng.lng);
    _reverseGeocode(e.latlng.lat, e.latlng.lng);
  });

  document.getElementById("picker-locate")?.addEventListener("click", () => {
    if (!navigator.geolocation) { Toast.show("Trình duyệt không hỗ trợ định vị.", "error"); return; }
    navigator.geolocation.getCurrentPosition(pos => {
      pickerMap.setView([pos.coords.latitude, pos.coords.longitude], 16);
      _placeMarker(pos.coords.latitude, pos.coords.longitude);
      _reverseGeocode(pos.coords.latitude, pos.coords.longitude);
    }, () => Toast.show("Không thể lấy vị trí.", "error"));
  });
}

function _placeMarker(lat, lng) {
  if (pickerMarker) pickerMap.removeLayer(pickerMarker);
  pickerMarker = L.marker([lat, lng]).addTo(pickerMap);
  const latEl = document.getElementById("input-lat");
  const lngEl = document.getElementById("input-lng");
  if (latEl) latEl.value = lat.toFixed(7);
  if (lngEl) lngEl.value = lng.toFixed(7);
}

async function _reverseGeocode(lat, lng) {
  try {
    const res  = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=vi`, { headers: { "Accept-Language": "vi" } });
    const data = await res.json();
    const el   = document.getElementById("input-address");
    if (el && data.display_name) el.value = data.display_name;
  } catch(e) {}
}

function _initSuggestForm(user, userData) {
  document.getElementById("img-file-input")?.addEventListener("change", function() {
    const file = this.files[0];
    if (!file) return;
    const wrap = document.getElementById("img-preview-wrap");
    const prev = document.getElementById("img-preview");
    if (wrap && prev) { prev.src = URL.createObjectURL(file); wrap.style.display = "block"; }
  });

  document.getElementById("suggest-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("[type=submit]");
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Đang gửi...';
    try {
      const fd        = new FormData(e.target);
      const imageFile = document.getElementById("img-file-input")?.files[0] || null;

      if (!imageFile) {
        Toast.show("Vui lòng đính kèm ảnh địa điểm để xác thực.", "error");
        btn.disabled = false; btn.textContent = "Gửi đề xuất";
        return;
      }
      const data = {
        title:           fd.get("title"),
        description:     fd.get("description"),
        lat:             fd.get("lat"),
        lng:             fd.get("lng"),
        address:         fd.get("address"),
        note:            fd.get("note"),
        helpTypes:       fd.getAll("helpTypes"),
        urgency:         fd.get("urgency"),
        peopleCount:     fd.get("peopleCount"),
        timeFrom:        fd.get("timeFrom"),
        timeTo:          fd.get("timeTo"),
        submittedBy:     user.uid,
        submittedByName: userData?.fullName || "",
      };
      if (!data.lat || !data.lng) {
        Toast.show("Vui lòng chọn vị trí trên bản đồ.", "error");
        btn.disabled = false; btn.textContent = "Gửi đề xuất";
        return;
      }
      await SuggestionModel.create(data, imageFile);

      // Thông báo cho tất cả admin/founder
      const allUsers = await UserModel.getAll();
      const admins   = allUsers.filter(u => u.role === "admin" || u.role === "founder");
      await NotificationModel.sendBulk(admins.map(u => u.uid), {
        type: "new_suggestion",
        title: "Đề xuất địa điểm mới",
        message: `${userData?.fullName || "Người dùng"} vừa đề xuất: "${data.title}"`,
        link: "/admin/suggestions",
      });

      Toast.show("Đã gửi đề xuất! Admin sẽ xét duyệt sớm.");
      router.navigate("/home");
    } catch (err) {
      console.error(err);
      Toast.show("Lỗi gửi đề xuất: " + err.message, "error");
      btn.disabled = false; btn.textContent = "Gửi đề xuất";
    }
  });
}

function _nextTick() {
  return new Promise(r => requestAnimationFrame(() => setTimeout(r, 50)));
}
