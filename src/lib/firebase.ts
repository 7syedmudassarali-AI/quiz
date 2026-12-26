import { initializeApp, getApp, deleteApp } from "firebase/app";
import { 
  getAuth, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup
} from "firebase/auth";
import { initializeFirestore } from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope("https://www.googleapis.com/auth/drive.file");
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const db = initializeFirestore(app, {
    ignoreUndefinedProperties: true
}, (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || undefined);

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

export { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup
};
