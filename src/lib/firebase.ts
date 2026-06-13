import { initializeApp, getApp, deleteApp } from "firebase/app";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId || undefined);

// Utility for creating users without logging out the current admin
export const getSecondaryAuth = () => {
    const secondaryAppName = "secondary-auth-app";
    try {
        const existingApp = getApp(secondaryAppName);
        deleteApp(existingApp);
    } catch (e) {
        // App doesn't exist, which is fine
    }
    const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
    return getAuth(secondaryApp);
};

export { createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail };
