// models/NotificationModel.js — Hệ thống thông báo
import { db } from "./firebase.js";
import {
  collection, doc, addDoc, getDocs, updateDoc, deleteDoc,
  query, where, orderBy, onSnapshot, serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

export const NotificationModel = {
  // Gửi thông báo đến 1 user
  async send(uid, { type, title, message, link = null }) {
    await addDoc(collection(db, "notifications"), {
      uid, type, title, message, link,
      read: false,
      createdAt: serverTimestamp(),
    });
  },

  // Gửi thông báo đến nhiều user cùng lúc
  async sendBulk(uids, payload) {
    for (const uid of uids) {
      await NotificationModel.send(uid, payload);
    }
  },

  // Lấy thông báo của 1 user (realtime listener)
  subscribe(uid, callback) {
    const q = query(
      collection(db, "notifications"),
      where("uid", "==", uid),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(q, snap => {
      const notifs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      callback(notifs);
    });
  },

  // Đánh dấu đã đọc
  async markRead(notifId) {
    await updateDoc(doc(db, "notifications", notifId), { read: true });
  },

  // Đánh dấu tất cả đã đọc
  async markAllRead(uid) {
    const q = query(
      collection(db, "notifications"),
      where("uid", "==", uid),
      where("read", "==", false)
    );
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    snap.docs.forEach(d => batch.update(d.ref, { read: true }));
    await batch.commit();
  },

  async delete(notifId) {
    await deleteDoc(doc(db, "notifications", notifId));
  },
};
