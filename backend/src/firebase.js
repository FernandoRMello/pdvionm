// Firebase initialization
// This module initializes the Firebase Admin SDK and returns a Firestore
// instance. A service account JSON should be provided via the
// environment variable FIREBASE_SERVICE_ACCOUNT_JSON. See the Firebase
// documentation for details on using service accounts in server environments.
// https://firebase.google.com/docs/firestore/quickstart#initialize

import { initializeApp } from "firebase/app";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyApGNXUL8VUUl3fF8aGWAhivZNchs8hJ1E",
  authDomain: "califlower-app.firebaseapp.com",
  projectId: "califlower-app",
  storageBucket: "califlower-app.firebasestorage.app",
  messagingSenderId: "1005135698786",
  appId: "1:1005135698786:web:bdf78a4ff123231b23aa3b"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize the Firebase app. Prefer a service account if available,
// otherwise fall back to the application default credentials. When
// running on Firebase Hosting with Cloud Functions, the default
// credentials are automatically provided.
if (firebaseConfig) {
  initializeApp({ credential: cert(firebaseConfig) });
} else {
  initializeApp({ credential: applicationDefault() });
}

const db = getFirestore();
export default db;