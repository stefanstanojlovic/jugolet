// Veza sa Firebase: prijava preko Google naloga i jedan zapis po igraču, i table izazova.
// Učitava se tek kad igrač otvori nalog ili izazov, ili je već prijavljen, pa ostale ne usporava.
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

  let sdk; // ceo Firebase, kad se jednom učita
  let auth; // modul za prijavu
  let store; // modul za podatke
  let session;
  let db;

  const inTime = (work) => {
    let timer;
    const late = new Promise((_, fail) => { timer = setTimeout(() => fail(new Error('timeout')), TIMEOUT); });
    return Promise.race([work, late]).finally(() => clearTimeout(timer));
  };

  // Vraća projekat pod datim imenom. Svako ime ima svoju prijavu.
  async function connect(name) {
    sdk ??= inTime(Promise.all(['app', 'auth', 'firestore-lite'].map((part) => import(`${SDK}${part}.js`)))).catch((error) => {
      sdk = null;
      throw error;
    });
    const [app, authModule, storeModule] = await sdk;
    [auth, store] = [authModule, storeModule];
    return app.getApps().find((one) => one.name === name) ?? app.initializeApp(CONFIG, name);
  }

  // Ime za nalog se ne menja: pod njim pregledač pamti ko je prijavljen.
  async function load(onUser) {
    const project = await connect('[DEFAULT]');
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

  // --- Izazovi. Uvek anonimna prijava, pa nadimak na tabli nije povezan sa Google nalogom. ---

  let guest; // { db, session } za izazove

  async function openGuest() {
    if (!guest) {
      const project = await connect('izazovi');
      guest = { db: store.getFirestore(project), session: auth.getAuth(project) };
    }
    await inTime(guest.session.authStateReady());
    return guest;
  }

  async function signGuest() {
    const { session: one } = await openGuest();
    if (!one.currentUser) await inTime(auth.signInAnonymously(one));
    return one.currentUser.uid;
  }

  const challengeAt = (id) => store.doc(guest.db, 'izazovi', id);
  const resultAt = (id, uid) => store.doc(guest.db, 'izazovi', id, 'rezultati', uid);
  const packed = ({ name, points, answers }) => ({ ime: name, poeni: points, odgovori: answers, kad: store.serverTimestamp() });

  // Izazov i prvi rezultat se upisuju zajedno, ili nijedan.
  async function createChallenge(id, questions, result) {
    const uid = await signGuest();
    const batch = store.writeBatch(guest.db);
    batch.set(challengeAt(id), { pitanja: questions, kad: store.serverTimestamp() });
    batch.set(resultAt(id, uid), packed(result));
    await inTime(batch.commit());
  }

  // Vraća { questions, results, me } ili null ako izazova nema.
  async function getChallenge(id) {
    await openGuest();
    const list = store.query(store.collection(guest.db, 'izazovi', id, 'rezultati'), store.orderBy('poeni', 'desc'), store.limit(Challenge.TOP));
    const [found, results] = await inTime(Promise.all([store.getDoc(challengeAt(id)), store.getDocs(list)]));
    if (!found.exists()) return null;
    return {
      questions: found.data().pitanja,
      results: results.docs.map((one) => {
        const { ime, poeni, odgovori, kad } = one.data();
        return { uid: one.id, name: ime, points: poeni, answers: odgovori, at: kad?.toMillis() };
      }),
      me: guest.session.currentUser?.uid ?? null,
    };
  }

  // Rezultat može da se upiše samo jednom. Ako je već tamo, odgovor na prošlo slanje nije stigao, pa je i to uspeh.
  async function sendResult(id, result) {
    const uid = await signGuest();
    try {
      await inTime(store.setDoc(resultAt(id, uid), packed(result)));
    } catch (error) {
      if (!(await inTime(store.getDoc(resultAt(id, uid)))).exists()) throw error;
    }
  }

  async function removeResult(id) {
    const uid = await signGuest();
    await inTime(store.deleteDoc(resultAt(id, uid)));
  }

  return { ready: Boolean(CONFIG), load, signIn, signOut, confirm, sync, remove, createChallenge, getChallenge, sendResult, removeResult };
})();
