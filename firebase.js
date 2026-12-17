import {initializeApp} from "firebase/app";
import {getAuth} from "firebase/auth";
import {getFirestore} from "firebase/firestore";
// Firebase project: sushmita-fabrics
const firebaseConfig = {
  apiKey: "AIzaSyCZP6DXqRwLQCTMWVcC7TPKlZ4szVpp97c",
  authDomain: "sushmita-fabrics.firebaseapp.com",
  projectId: "sushmita-fabrics",
  storageBucket: "sushmita-fabrics.firebasestorage.app",
  messagingSenderId: "860533143918",
  appId: "1:860533143918:web:875fcab54a67e79e7ca97f",
  measurementId: "G-MZNGY0L4N6"
};
const app=initializeApp(firebaseConfig);
export const auth=getAuth(app);
export const db=getFirestore(app);