// Veza sa Firebase: prijava preko Google naloga i jedan zapis po igraču.
// Učitava se tek kad igrač otvori nalog ili je već prijavljen, pa ostale ne usporava.
const Cloud = (() => {
  // Podešavanja iz Firebase konzole. Nisu tajna: pristup čuvaju pravila iz firestore.rules.
  // Kad je ovde null, igra nigde ne nudi nalog.
  const CONFIG = {
    apiKey: 'AIzaSyAyYWYJPT9k6ZAZyN9eDI7bbl65EGOH3I4',
    authDomain: 'jugolet-5ed10.firebaseapp.com',
    projectId: 'jugolet-5ed10',
    appId: '1:199969957623:web:cc813a6f14dc6e984e55f2',
  };

  const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
  const TIMEOUT = 20000;

  let auth; // modul za prijavu
  let store; // modul za podatke
  let session;
  let db;

  const inTime = (work) => {
    let timer;
    const late = new Promise((_, fail) => { timer = setTimeout(() => fail(new Error('timeout')), TIMEOUT); });
    return Promise.race([work, late]).finally(() => clearTimeout(timer));
  };

  async function load(onUser) {
    const [app, authModule, storeModule] = await inTime(Promise.all(['app', 'auth', 'firestore-lite'].map((name) => import(`${SDK}${name}.js`))));
    [auth, store] = [authModule, storeModule];
    const project = app.getApps()[0] ?? app.initializeApp(CONFIG);
    session = auth.getAuth(project);
    session.languageCode = 'sr';
    db = store.getFirestore(project);
    auth.onAuthStateChanged(session, (user) => onUser(user && { uid: user.uid, name: user.displayName || user.email || 'Google nalog' }));
  }

  function google() {
    const provider = new auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return provider;
  }

  // Mora da se zove pravo iz klika, inače pregledač blokira prozor za prijavu.
  const signIn = () => auth.signInWithPopup(session, google());
  const confirm = () => auth.reauthenticateWithPopup(session.currentUser, google());
  const signOut = () => auth.signOut(session);
  const place = (uid) => store.doc(db, 'igraci', uid);

  // `step` dobija ono što je na serveru ili null, a vraća nov zapis ili null ako nema šta da se menja.
  // Ako je drugi uređaj u međuvremenu nešto upisao, Firebase zove `step` ponovo.
  const sync = (uid, step) => inTime(store.runTransaction(db, async (change) => {
    const found = await change.get(place(uid));
    const next = step(found.exists() ? found.data() : null);
    if (next) change.set(place(uid), { ...next, updated: store.serverTimestamp() });
  }));

  async function remove(uid) {
    await inTime(store.deleteDoc(place(uid)));
    await auth.deleteUser(session.currentUser);
  }

  return { ready: Boolean(CONFIG), load, signIn, signOut, confirm, sync, remove };
})();
