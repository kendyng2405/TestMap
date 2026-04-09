// controllers/AdminController.js
import { LocationModel, HELP_TYPES, URGENCY } from "../models/LocationModel.js";
import { UserModel } from "../models/UserModel.js";
import { SuggestionModel } from "../models/SuggestionModel.js";
import { NotificationModel } from "../models/NotificationModel.js";
import { renderView } from "../views/ViewEngine.js";
import { Toast } from "../views/components/Toast.js";
import { router } from "./Router.js";

export const AdminController = {
  async dashboard({ userData }) {
    const [locations, members, suggestions] = await Promise.all([
      LocationModel.findAll(false),
      UserModel.getLeaderboard(50),
      SuggestionModel.findPending(),
    ]);
    renderView("admin-dashboard", {
      userData, locations, members,
      pendingSuggestions: suggestions.length,
      stats: {
        total: locations.length,
        active: locations.filter(l => l.isActive).length,
        critical: locations.filter(l => l.urgency === "critical").length,
        members: members.length,
      }
    });
    _initDashboardEvents(locations);
  },

  async showCreate({ userData }) {
    renderView("admin-location-form", { userData, location: null, helpTypes: HELP_TYPES, urgency: URGENCY });
    await _nextTick();
    _initMapPicker(null, null);
    _initLocationForm(null, userData);
  },

  async showEdit({ userData, params }) {
    const location = await LocationModel.findById(params.id);
    if (!location) {
      Toast.show("Không tìm thấy địa điểm.", "error");
      router.navigate("/admin/dashboard");
      return;
    }
    renderView("admin-location-form", { userData, location, helpTypes: HELP_TYPES, urgency: URGENCY });
    await _nextTick();
    _initMapPicker(location.lat, location.lng);
    _initLocationForm(location, userData);
  },

  async showSuggestions({ userData }) {
    const suggestions = await SuggestionModel.findAll();
    renderView("admin-suggestions", { userData, suggestions });
    _initSuggestionEvents(userData);
  },

  async showUsers({ userData }) {
    if (userData?.role !== "founder") {
      router.navigate("/admin/dashboard");
      return;
    }
    const users = await UserModel.getAll();
    renderView("admin-users", { userData, users });
    _initUserManagement(userData);
  },
};

function _initDashboardEvents(locations) {
  document.getElementById("loc-search")?.addEventListener("input", (e) => {
    const q = e.target.value.toLowerCase();
    document.querySelectorAll(".loc-row").forEach(row => {
      row.style.display = row.textContent.toLowerCase().includes(q) ? "" : "none";
    });
  });

  document.getElementById("locations-tbody")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    if (action === "toggle") {
      const loc = locations.find(l => l.id === id);
      if (!loc) return;
      await LocationModel.toggleActive(id, !loc.isActive);
      Toast.show(`Đã ${loc.isActive ? "ẩn" : "hiện"} địa điểm.`);
      router.navigate("/admin/dashboard");
    }
    if (action === "delete") {
      if (!confirm("Xác nhận xóa địa điểm này?")) return;
      await LocationModel.delete(id);
      Toast.show("Đã xóa địa điểm.");
      router.navigate("/admin/dashboard");
    }
  });
}

function _initSuggestionEvents(userData) {
  const tbody = document.getElementById("suggestions-tbody");
  if (!tbody) return;

  tbody.addEventListener("click", async (e) => {
    const approveBtn = e.target.closest(".approve-btn");
    const rejectBtn  = e.target.closest(".reject-btn");
    const deleteBtn  = e.target.closest(".delete-sug-btn");

    if (approveBtn) {
      const id = approveBtn.dataset.id;
      try {
        approveBtn.disabled = true;
        approveBtn.innerHTML = '<span class="spinner"></span>';
        const sug = await SuggestionModel.findById(id);
        if (!sug) { Toast.show("Không tìm thấy đề xuất.", "error"); return; }
        await LocationModel.create({
          title: sug.title, description: sug.description,
          lat: sug.lat, lng: sug.lng, address: sug.address,
          helpTypes: sug.helpTypes, urgency: sug.urgency,
          peopleCount: sug.peopleCount, timeFrom: sug.timeFrom,
          timeTo: sug.timeTo, note: sug.note, imageUrl: sug.imageUrl,
          createdBy: userData?.uid,
        });
        await SuggestionModel.approve(id);
        if (sug.submittedBy) {
          await NotificationModel.send(sug.submittedBy, {
            type: "suggestion_approved",
            title: "Đề xuất được duyệt ✅",
            message: `Địa điểm "${sug.title}" của bạn đã được xác nhận và thêm vào bản đồ!`,
            link: "/home",
          });
        }
        Toast.show("Đã duyệt và thêm địa điểm vào bản đồ!");
        approveBtn.closest("tr").style.opacity = "0.4";
        approveBtn.closest("td").innerHTML = '<span style="color:#22C55E;font-weight:700;font-size:.8rem">✅ Đã duyệt</span>';
      } catch (err) {
        console.error(err);
        Toast.show("Lỗi duyệt: " + err.message, "error");
        approveBtn.disabled = false;
        approveBtn.textContent = "Duyệt";
      }
    }

    if (rejectBtn) {
      document.getElementById("reject-sug-id").value  = rejectBtn.dataset.id;
      document.getElementById("reject-sug-uid").value = rejectBtn.dataset.uid || "";
      document.getElementById("reject-sug-name").textContent = rejectBtn.dataset.name || "";
      document.getElementById("reject-reason").value  = "";
      document.getElementById("reject-modal").style.display = "flex";
    }

    if (deleteBtn) {
      if (!confirm("Xóa đề xuất này?")) return;
      await SuggestionModel.delete(deleteBtn.dataset.id);
      deleteBtn.closest("tr").remove();
      Toast.show("Đã xóa đề xuất.");
    }
  });

  const closeRejectModal = () => document.getElementById("reject-modal").style.display = "none";
  document.getElementById("reject-modal-close")?.addEventListener("click", closeRejectModal);
  document.getElementById("reject-modal-cancel")?.addEventListener("click", closeRejectModal);
  document.getElementById("reject-modal")?.addEventListener("click", e => { if (e.target === e.currentTarget) closeRejectModal(); });

  document.getElementById("reject-form")?.addEventListener("submit", async e => {
    e.preventDefault();
    const id     = document.getElementById("reject-sug-id").value;
    const uid    = document.getElementById("reject-sug-uid").value;
    const reason = document.getElementById("reject-reason").value.trim();
    const name   = document.getElementById("reject-sug-name").textContent;
    const btn    = e.target.querySelector("[type=submit]");
    btn.disabled = true;
    try {
      await SuggestionModel.reject(id, reason);
      if (uid) {
        await NotificationModel.send(uid, {
          type: "suggestion_rejected",
          title: "Đề xuất không được duyệt ❌",
          message: `Địa điểm "${name}" không được duyệt.${reason ? " Lý do: " + reason : ""}`,
          link: "/suggest",
        });
      }
      Toast.show("Đã từ chối đề xuất.");
      closeRejectModal();
      router.navigate("/admin/suggestions");
    } catch (err) {
      Toast.show("Lỗi: " + err.message, "error");
    }
    btn.disabled = false;
  });
}

function _initUserManagement(currentUserData) {
  document.getElementById("user-search")?.addEventListener("input", e => {
    const q = e.target.value.toLowerCase();
    document.querySelectorAll(".user-row").forEach(row => {
      row.style.display = (row.dataset.search || "").toLowerCase().includes(q) ? "" : "none";
    });
  });

  document.getElementById("users-tbody")?.addEventListener("change", async e => {
    const sel = e.target.closest(".role-select");
    if (!sel) return;
    const uid  = sel.dataset.uid;
    const role = sel.value;
    if (uid === currentUserData?.uid) {
      Toast.show("Không thể thay đổi vai trò của chính mình.", "error");
      sel.value = currentUserData.role;
      return;
    }
    try {
      await UserModel.setRole(uid, role);
      Toast.show("Đã cập nhật vai trò.");
    } catch (err) {
      Toast.show("Lỗi cập nhật vai trò: " + err.message, "error");
    }
  });

  document.getElementById("users-tbody")?.addEventListener("click", async e => {
    const editBtn = e.target.closest(".edit-user-btn");
    if (editBtn) {
      document.getElementById("edit-uid").value      = editBtn.dataset.uid;
      document.getElementById("edit-fullname").value = editBtn.dataset.name;
      document.getElementById("edit-email").value    = editBtn.dataset.email;
      document.getElementById("edit-phone").value    = editBtn.dataset.phone;
      document.getElementById("edit-points").value   = editBtn.dataset.points;
      document.getElementById("edit-user-modal").style.display = "flex";
      return;
    }
    const delBtn = e.target.closest(".delete-user-btn");
    if (delBtn) {
      const uid  = delBtn.dataset.uid;
      const name = delBtn.dataset.name;
      if (uid === currentUserData?.uid) { Toast.show("Không thể xóa tài khoản của chính mình.", "error"); return; }
      if (!confirm(`Xác nhận xóa tài khoản "${name}"?`)) return;
      try {
        await UserModel.deleteUserDoc(uid);
        delBtn.closest("tr").remove();
        Toast.show("Đã xóa người dùng.");
      } catch (err) {
        Toast.show("Lỗi xóa: " + err.message, "error");
      }
    }
    const warnBtn = e.target.closest(".warn-user-btn");
    if (warnBtn) {
      document.getElementById("warn-uid").value  = warnBtn.dataset.uid;
      document.getElementById("warn-name").textContent = warnBtn.dataset.name;
      document.getElementById("warn-reason").value = "";
      document.getElementById("warn-modal").style.display = "flex";
    }
  });

  // Edit modal
  const closeEditModal = () => document.getElementById("edit-user-modal").style.display = "none";
  document.getElementById("modal-close-btn")?.addEventListener("click", closeEditModal);
  document.getElementById("modal-cancel-btn")?.addEventListener("click", closeEditModal);
  document.getElementById("edit-user-modal")?.addEventListener("click", e => { if (e.target === e.currentTarget) closeEditModal(); });

  document.getElementById("edit-user-form")?.addEventListener("submit", async e => {
    e.preventDefault();
    const btn      = e.target.querySelector("[type=submit]");
    const uid      = e.target.uid.value;
    const fullName = e.target.fullName.value.trim();
    const phone    = e.target.phone.value.trim();
    const points   = parseInt(e.target.points?.value) || 0;
    btn.disabled   = true;
    try {
      await UserModel.update(uid, { fullName, phone, points });
      const editBtnEl = document.querySelector(`.edit-user-btn[data-uid="${uid}"]`);
      if (editBtnEl) {
        const row = editBtnEl.closest("tr");
        editBtnEl.dataset.name   = fullName;
        editBtnEl.dataset.phone  = phone;
        editBtnEl.dataset.points = points;
        const nameCell = row?.querySelector(".user-fullname");
        if (nameCell) nameCell.textContent = fullName;
        const ptsCell = row?.querySelector(".user-points");
        if (ptsCell) ptsCell.textContent = points;
        row.dataset.search = fullName + " " + editBtnEl.dataset.email;
      }
      Toast.show("Đã cập nhật thông tin.");
      closeEditModal();
    } catch (err) {
      Toast.show("Lỗi cập nhật: " + err.message, "error");
    }
    btn.disabled = false;
  });

  // Warn modal
  const closeWarnModal = () => document.getElementById("warn-modal").style.display = "none";
  document.getElementById("warn-modal-close")?.addEventListener("click", closeWarnModal);
  document.getElementById("warn-modal-cancel")?.addEventListener("click", closeWarnModal);
  document.getElementById("warn-modal")?.addEventListener("click", e => { if (e.target === e.currentTarget) closeWarnModal(); });

  document.getElementById("warn-form")?.addEventListener("submit", async e => {
    e.preventDefault();
    const uid    = document.getElementById("warn-uid").value;
    const reason = document.getElementById("warn-reason").value.trim();
    const name   = document.getElementById("warn-name").textContent;
    const btn    = e.target.querySelector("[type=submit]");
    if (!reason) { Toast.show("Vui lòng nhập lý do cảnh báo.", "error"); return; }
    btn.disabled = true;
    try {
      await NotificationModel.send(uid, {
        type: "warning",
        title: "⚠️ Cảnh báo từ quản trị viên",
        message: reason,
        link: null,
      });
      Toast.show(`Đã gửi cảnh báo đến ${name}.`);
      closeWarnModal();
    } catch (err) {
      Toast.show("Lỗi gửi cảnh báo: " + err.message, "error");
    }
    btn.disabled = false;
  });
}

let pickerMap = null, pickerMarker = null;

function _initMapPicker(lat, lng) {
  const el = document.getElementById("map-picker");
  if (!el) return;
  if (pickerMap) {
    try { pickerMap.off(); pickerMap.remove(); } catch(e) {}
    pickerMap = null; pickerMarker = null;
  }
  pickerMap = L.map("map-picker", { center: [lat || 16.047, lng || 108.206], zoom: lat ? 15 : 6 });
  L.tileLayer("https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
    subdomains: ["mt0","mt1","mt2","mt3"],
    attribution: '&copy; <a href="https://www.google.com/maps">Google Maps</a>',
    maxZoom: 20,
  }).addTo(pickerMap);
  if (lat && lng) _placePickerMarker(lat, lng);
  pickerMap.on("click", e => { _placePickerMarker(e.latlng.lat, e.latlng.lng); _reverseGeocode(e.latlng.lat, e.latlng.lng); });
  document.getElementById("picker-locate")?.addEventListener("click", () => {
    if (!navigator.geolocation) { Toast.show("Trình duyệt không hỗ trợ định vị.", "error"); return; }
    navigator.geolocation.getCurrentPosition(pos => {
      pickerMap.setView([pos.coords.latitude, pos.coords.longitude], 16);
      _placePickerMarker(pos.coords.latitude, pos.coords.longitude);
      _reverseGeocode(pos.coords.latitude, pos.coords.longitude);
    }, () => Toast.show("Không thể lấy vị trí.", "error"));
  });
}

function _placePickerMarker(lat, lng) {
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

function _initLocationForm(location, userData) {
  document.getElementById("img-file-input")?.addEventListener("change", function() {
    const file = this.files[0];
    if (!file) return;
    const wrap = document.getElementById("img-preview-wrap");
    const prev = document.getElementById("img-preview");
    if (wrap && prev) { prev.src = URL.createObjectURL(file); wrap.style.display = "block"; }
  });

  document.getElementById("location-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("[type=submit]");
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Đang lưu...';
    try {
      const fd        = new FormData(e.target);
      const imageFile = document.getElementById("img-file-input")?.files[0] || null;
      const data = {
        title: fd.get("title"), description: fd.get("description"),
        lat: fd.get("lat"), lng: fd.get("lng"), address: fd.get("address"),
        note: fd.get("note"), helpTypes: fd.getAll("helpTypes"),
        urgency: fd.get("urgency"), peopleCount: fd.get("peopleCount"),
        timeFrom: fd.get("timeFrom"), timeTo: fd.get("timeTo"),
        existingImageUrl: location?.imageUrl || null, createdBy: userData?.uid,
      };
      if (!data.lat || !data.lng) {
        Toast.show("Vui lòng chọn vị trí trên bản đồ.", "error");
        btn.disabled = false; btn.textContent = location ? "Lưu thay đổi" : "Thêm địa điểm";
        return;
      }
      if (location) { await LocationModel.update(location.id, data, imageFile); Toast.show("Đã cập nhật địa điểm!"); }
      else          { await LocationModel.create(data, imageFile); Toast.show("Đã thêm địa điểm mới!"); }
      router.navigate("/admin/dashboard");
    } catch (err) {
      console.error(err);
      Toast.show("Lỗi lưu địa điểm: " + err.message, "error");
      btn.disabled = false; btn.textContent = location ? "Lưu thay đổi" : "Thêm địa điểm";
    }
  });
}

function _nextTick() {
  return new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 50)));
}
