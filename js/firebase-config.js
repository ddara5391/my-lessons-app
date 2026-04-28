import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDm1ub8L6DCBNVl5o7ODBhuNv9GxYMK6Hg",
  authDomain: "my-lessons-app-1a672.firebaseapp.com",
  projectId: "my-lessons-app-1a672",
  storageBucket: "my-lessons-app-1a672.firebasestorage.app",
  messagingSenderId: "164455314510",
  appId: "1:164455314510:web:29effaabbeea20c227ff1f",
  measurementId: "G-0T5T811ZT5"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);