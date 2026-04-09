// models/SuggestionModel.js — Đề xuất địa điểm từ người dùng
import { db, storage } from "./firebase.js";
import {
  collection, doc, addDoc, getDoc, getDocs, updateDoc,
  deleteDoc, query, orderBy, where, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import {
  ref, uploadBytes, getDownloadURL
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js";

async function uploadSuggestionImage(file) {
  const ext = file.name.split(".").pop() || "jpg";
  const fileName = `suggestions/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
  const storageRef = ref(storage, fileName);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return await getDownloadURL(storageRef);
}

export const SuggestionModel = {
  async create(data, imageFile = null) {
    let imageUrl = null;
    if (imageFile) imageUrl = await uploadSuggestionImage(imageFile);
    const suggestion = {
      title:       data.title,
      description: data.description || "",
      lat:         parseFloat(data.lat),
      lng:         parseFloat(data.lng),
      address:     data.address || "",
      helpTypes:   data.helpTypes || [],
      urgency:     data.urgency || "normal",
      peopleCount: parseInt(data.peopleCount) || 1,
      timeFrom:    data.timeFrom || "",
      timeTo:      data.timeTo || "",
      note:        data.note || "",
      imageUrl,
      status:      "pending",   // pending | approved | rejected
      rejectReason: null,
      submittedBy:  data.submittedBy,
      submittedByName: data.submittedByName || "",
      createdAt:   serverTimestamp(),
    };
    const docRef = await addDoc(collection(db, "suggestions"), suggestion);
    return { id: docRef.id, ...suggestion };
  },

  async findAll() {
    const q = query(collection(db, "suggestions"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },

  async findPending() {
    const q = query(collection(db, "suggestions"), where("status", "==", "pending"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },

  async findById(id) {
    const snap = await getDoc(doc(db, "suggestions", id));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  },

  async approve(id) {
    await updateDoc(doc(db, "suggestions", id), {
      status: "approved",
      reviewedAt: serverTimestamp(),
    });
  },

  async reject(id, reason) {
    await updateDoc(doc(db, "suggestions", id), {
      status: "rejected",
      rejectReason: reason || "",
      reviewedAt: serverTimestamp(),
    });
  },

  async delete(id) {
    await deleteDoc(doc(db, "suggestions", id));
  },
};
