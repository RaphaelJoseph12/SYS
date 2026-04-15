// Replace these values with your Firebase project configuration.
// Do NOT hardcode these values in index.html.

import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyCyYaMHMbgSHE8C3PoGFuSWXiNRLyKCPJY",
  authDomain: "pbsystem-8abf7.firebaseapp.com",
  databaseURL: "https://pbsystem-8abf7-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "pbsystem-8abf7",
  storageBucket: "pbsystem-8abf7.firebasestorage.app",
  messagingSenderId: "1021234277511",
  appId: "1:1021234277511:web:c72e08643569d40938dc22",
  measurementId: "G-751VSW0PWN"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);