// Optional Firebase Google Sign-In & Cloud Save (disabled until world/firebase-config.js is filled in).
const CFG = (typeof window !== 'undefined' && window.DIGIMON_FIREBASE_CONFIG) || {};
export const isFirebaseConfigured = !!(CFG.apiKey && CFG.projectId && CFG.authDomain);

let auth = null;
let db = null;
let currentUser = null;

export function getFirebaseUser() { return currentUser; }

export async function signInWithGoogle() {
  if (!isFirebaseConfigured) {
    return { ok: false, reason: 'Firebase not configured yet — paste your free Firebase web config into world/firebase-config.js.' };
  }
  try {
    const appMod = await import(/* @vite-ignore */ 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js');
    const authMod = await import(/* @vite-ignore */ 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js');
    const fsMod = await import(/* @vite-ignore */ 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
    const app = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(CFG);
    auth = authMod.getAuth(app);
    db = fsMod.getFirestore(app);
    const provider = new authMod.GoogleAuthProvider();
    const res = await authMod.signInWithPopup(auth, provider);
    currentUser = { uid: res.user.uid, name: res.user.displayName || 'Tamer', email: res.user.email || '' };
    return { ok: true, user: currentUser, fsMod };
  } catch (e) {
    return { ok: false, reason: String(e && e.message || e) };
  }
}

export async function cloudSave(payload) {
  if (!db || !currentUser) return false;
  try {
    const fsMod = await import(/* @vite-ignore */ 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
    await fsMod.setDoc(fsMod.doc(db, 'tamers', currentUser.uid), { save: JSON.stringify(payload), updatedAt: Date.now() });
    return true;
  } catch { return false; }
}

export async function cloudLoad() {
  if (!db || !currentUser) return null;
  try {
    const fsMod = await import(/* @vite-ignore */ 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
    const snap = await fsMod.getDoc(fsMod.doc(db, 'tamers', currentUser.uid));
    return snap.exists() ? JSON.parse(snap.data().save) : null;
  } catch { return null; }
}
