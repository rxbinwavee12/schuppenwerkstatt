const DB_KEY = 'schuppenwerkstatt_live_v3';
const DATA_VERSION = 5;

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyA7rx2ioY8ekBAdaJ2xdBlI63Tsz5JC5Ps",
  authDomain: "schubbnwerkstatt.firebaseapp.com",
  databaseURL: "https://schubbnwerkstatt-default-rtdb.firebaseio.com",
  projectId: "schubbnwerkstatt",
  storageBucket: "schubbnwerkstatt.firebasestorage.app",
  messagingSenderId: "1064153047044",
  appId: "1:1064153047044:web:5f82c2ad2b002027bf9551",
  measurementId: "G-V2BMQ6NHQJ"
};

let db, auth, unsubscribeSnapshot = null;

const defaultData = {
  theme: 'dark', user: null, schuppenStatus: 'CLOSE', statusAuthor: '', statusTime: Date.now(),
  dataVersion: DATA_VERSION,
  links: {
    whatsapp: 'https://chat.whatsapp.com/FGbk0q0kjmhDI9UXSt4TMg?s=cl&p=a&iam=2',
    instagram: 'https://ig.me/j/Aba2upRTlMZi1d6g/',
    snapchat: 'https://snapchat.com/t/zl8CtdS1',
    discord: 'https://discord.gg/'
  },
  settings: { shedModuleEnabled: false, hapticsEnabled: true },
  presence: [],
  polls: [],
  vehicles: [],
  spots: [],
  playlists: [],
  tracks: [],
  trunkHelper: [],
  quotes: [],
  rules: [],
  drinks: [],
  balance: 0.00
};

let state = JSON.parse(localStorage.getItem(DB_KEY)) || { ...defaultData };
// KRITISCHER FIX: Falls state aus alten Versionen stammt, wo arrays fehlen, sicher aufbauen!
if (!state.dataVersion || state.dataVersion < DATA_VERSION) {
  state.links = { ...defaultData.links };
  if (!state.settings) state.settings = { ...defaultData.settings };
  state.settings.shedModuleEnabled = false;
  state.presence = Array.isArray(state.presence) ? state.presence : [];
  state.polls = Array.isArray(state.polls) && state.polls.length > 0 ? state.polls : [...defaultData.polls];
  state.spots = Array.isArray(state.spots) && state.spots.length > 0 ? state.spots : [...defaultData.spots];
  state.playlists = Array.isArray(state.playlists) && state.playlists.length > 0 ? state.playlists : [...defaultData.playlists];
  state.tracks = Array.isArray(state.tracks) && state.tracks.length > 0 ? state.tracks : [...defaultData.tracks];
  state.trunkHelper = Array.isArray(state.trunkHelper) && state.trunkHelper.length > 0 ? state.trunkHelper : [...defaultData.trunkHelper];
  state.quotes = Array.isArray(state.quotes) && state.quotes.length > 0 ? state.quotes : [...defaultData.quotes];
  state.rules = Array.isArray(state.rules) && state.rules.length > 0 ? state.rules : [...defaultData.rules];

  if (state.vehicles) {
    state.vehicles = state.vehicles.filter(v => ['Limousine', 'Kompakt', 'Kombi', 'Coupé', 'SUV', 'Cabrio', 'Projektauto'].includes(v.type));
  }
  if (!state.vehicles || state.vehicles.length === 0) state.vehicles = [...defaultData.vehicles];

  state.dataVersion = DATA_VERSION;
  saveState();
}

function saveState() {
  localStorage.setItem(DB_KEY, JSON.stringify(state));
  if (db && auth && auth.currentUser) {
    db.collection('schuppen').doc('live').set(state).catch(console.error);
  }
}

function initFirebase() {
  if (!window.firebase) { setTimeout(initFirebase, 100); return; }

  if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
  db = firebase.firestore();
  auth = firebase.auth();

  auth.onAuthStateChanged(user => {
    if (user) {
      document.getElementById('auth-modal').classList.add('hidden');
      setAuthLoading(false);

      if (unsubscribeSnapshot) unsubscribeSnapshot();
      unsubscribeSnapshot = db.collection('schuppen').doc('live').onSnapshot(doc => {
        if (doc.exists) {
          const remoteState = doc.data();
          if (remoteState.dataVersion >= state.dataVersion) {
            state = remoteState;
            localStorage.setItem(DB_KEY, JSON.stringify(state));
            renderApp('');
          }
        } else {
          saveState(); // Init cloud db
        }
      });
    } else {
      document.getElementById('auth-modal').classList.remove('hidden');
    }
  });
}

let isAuthLoading = false;
let authMode = 'login';

window.switchAuthMode = function(mode) {
  if (isAuthLoading) return;
  authMode = mode;
  document.getElementById('auth-mode-login').className = mode === 'login' ? 'auth-mode-btn active' : 'auth-mode-btn';
  document.getElementById('auth-mode-register').className = mode === 'register' ? 'auth-mode-btn active' : 'auth-mode-btn';

  document.getElementById('auth-name-group').style.display = mode === 'register' ? 'block' : 'none';
  document.getElementById('auth-forgot-link').style.display = mode === 'login' ? 'block' : 'none';

  const btn = document.getElementById('auth-main-btn');
  btn.innerHTML = mode === 'login' ? 'Einloggen' : 'Account erstellen';

  document.getElementById('auth-error').classList.add('hidden');
};

window.togglePass = function(id, btn) {
  const el = document.getElementById(id);
  if (el.type === 'password') {
    el.type = 'text';
    btn.innerHTML = '<svg width="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>';
  } else {
    el.type = 'password';
    btn.innerHTML = '<svg width="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
  }
};

function setAuthLoading(loading, success = false) {
  isAuthLoading = loading;
  const form = document.getElementById('auth-form');
  const btn = document.getElementById('auth-main-btn');
  const errBox = document.getElementById('auth-error');

  document.getElementById('auth-email').disabled = loading;
  document.getElementById('auth-pass').disabled = loading;
  document.getElementById('auth-name').disabled = loading;

  if (loading) {
    if(document.activeElement) document.activeElement.blur();
    form.classList.add('is-loading');
    errBox.classList.add('hidden');
    btn.innerHTML = `<span class="spinner"></span> ${authMode === 'login' ? 'Wird angemeldet...' : 'Account wird erstellt...'}`;
  } else {
    form.classList.remove('is-loading');
    if (success) {
      btn.innerHTML = `<svg width="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:8px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg> Erfolgreich!`;
      btn.style.background = 'var(--ok)';
    } else {
      btn.innerHTML = authMode === 'login' ? 'Einloggen' : 'Account erstellen';
      btn.style.background = '';
    }
  }
}

function showAuthError(code) {
  const box = document.getElementById('auth-error');
  const txt = document.getElementById('auth-error-text');

  let msg = 'Anmeldung fehlgeschlagen. Bitte Eingaben prüfen.';
  if (code === 'auth/invalid-email') msg = 'Bitte gib eine gültige E-Mail-Adresse ein.';
  else if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/user-not-found') msg = 'E-Mail oder Passwort stimmt nicht.';
  else if (code === 'auth/email-already-in-use') msg = 'Diese E-Mail ist bereits registriert. Bitte melde dich an.';
  else if (code === 'auth/weak-password') msg = 'Das Passwort muss mindestens 6 Zeichen lang sein.';
  else if (code === 'auth/too-many-requests') msg = 'Zu viele Versuche. Bitte warte kurz und probiere es erneut.';
  else if (code === 'auth/network-request-failed') msg = 'Keine Internetverbindung. Bitte prüfe dein Netz.';

  txt.innerText = msg;
  box.classList.remove('hidden');

  box.classList.remove('shake');
  void box.offsetWidth;
  box.classList.add('shake');
}

window.executeAuth = async function() {
  if (isAuthLoading) return;

  const email = document.getElementById('auth-email').value.trim();
  const pass = document.getElementById('auth-pass').value;

  if (!email || !pass) {
    showAuthError('auth/invalid-email');
    return;
  }

  setAuthLoading(true);

  try {
    if (authMode === 'login') {
      await auth.signInWithEmailAndPassword(email, pass);
    } else {
      const name = document.getElementById('auth-name').value.trim();
      if (!name) throw { code: 'auth/invalid-name', message: 'Bitte Spitzname eingeben' };

      const cred = await auth.createUserWithEmailAndPassword(email, pass);
      await db.collection('users').doc(cred.user.uid).set({
        uid: cred.user.uid,
        name: name,
        email: email,
        role: 'member',
        crewTitle: 'Fahrer',
        carLabel: '',
        avatarColor: '#FF6B00',
        avatarDataUrl: '',
        presenceStatus: 'out',
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
    }
    setAuthLoading(false, true);
  } catch (err) {
    console.error(err);
    setAuthLoading(false);
    showAuthError(err.code || 'unknown');
  }
};

window.resetPassword = async function() {
  if (isAuthLoading) return;
  const email = document.getElementById('auth-email').value.trim();
  if (!email) {
    showAuthError('auth/invalid-email');
    return;
  }

  setAuthLoading(true);
  try {
    await auth.sendPasswordResetEmail(email);
    setAuthLoading(false);
    alert('Link zum Zurücksetzen des Passworts wurde gesendet!');
  } catch (err) {
    setAuthLoading(false);
    showAuthError(err.code);
  }
};

window.logoutFirebase = () => {
  if(auth) {
    if(unsubscribeSnapshot) unsubscribeSnapshot();
    auth.signOut();
  }
};

function applyTheme() {
  const root = document.documentElement;
  const meta = document.getElementById('theme-color-meta');
  let t = state.theme === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : state.theme;
  root.className = t;
  meta.setAttribute('content', t === 'dark' ? '#0C0E12' : '#EEF1F5');
}

function vibrate(ms) {
  if (!state.settings.hapticsEnabled) return;
  if (window.AndroidBridge && window.AndroidBridge.vibrate) window.AndroidBridge.vibrate(ms);
  else if (navigator.vibrate) navigator.vibrate(ms);
}

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(console.error));
}

const sheetOverlay = document.getElementById('sheet-overlay');
const bottomSheet = document.getElementById('bottom-sheet');
const sheetContent = document.getElementById('sheet-content');
let sheetStartY = 0, sheetCurrentY = 0;

function openSheet(html) {
  vibrate(10);
  sheetContent.innerHTML = html;
  sheetOverlay.classList.add('active');
  bottomSheet.classList.add('active');
  bottomSheet.style.transform = `translateY(0px)`;
}
window.closeSheet = function() {
  bottomSheet.style.transform = `translateY(100%)`;
  sheetOverlay.classList.remove('active');
  setTimeout(() => sheetContent.innerHTML = '', 300);
};

sheetOverlay.addEventListener('click', closeSheet);
bottomSheet.addEventListener('touchstart', e => { sheetStartY = e.touches[0].clientY; sheetCurrentY = 0; }, {passive:true});
bottomSheet.addEventListener('touchmove', e => {
  const y = e.touches[0].clientY - sheetStartY;
  if (y > 0) { sheetCurrentY = y; bottomSheet.style.transform = `translateY(${y}px)`; }
}, {passive:true});
bottomSheet.addEventListener('touchend', () => {
  if (sheetCurrentY > 100) closeSheet();
  else bottomSheet.style.transform = `translateY(0px)`;
});

const contentArea = document.getElementById('content');
const tabs = ['dashboard', 'garage', 'fridge', 'sound', 'crew'];
let currentTab = 'dashboard';
let subTabGarage = 'cars';
let subTabSpots = 'spots';
let obdFilter = '';
let spotsFilter = 'Alle';

const obd2codes = [
  { c: 'P0101', d: 'Luftmassenmesser Signal unplausibel', u: 'LMM defekt, Falschluft, Kabelbruch' },
  { c: 'P0118', d: 'Kühlmittelsensor Signal zu hoch', u: 'Sensor defekt, Kabelbruch, Stecker' },
  { c: 'P0171', d: 'Gemisch zu mager (Bank 1)', u: 'Falschluft, LMM defekt, Kraftstoffdruck' },
  { c: 'P0300', d: 'Fehlzündungen erkannt (mehrere)', u: 'Zündspule, Kerzen, Injektor, Kompression' },
  { c: 'P0340', d: 'Nockenwellensensor Signal', u: 'Sensor defekt, Steuerzeiten verstellt' },
  { c: 'P0401', d: 'AGR-System Durchfluss zu gering', u: 'AGR-Ventil verkokt, Unterdruckschlauch' },
  { c: 'P0420', d: 'Katalysator-Wirkungsgrad zu gering', u: 'Kat defekt, Lambdasonde defekt' },
  { c: 'P0505', d: 'Leerlaufregelung Fehlfunktion', u: 'Leerlaufsteller, Drosselklappe' }
];

function getTuevStatus(tuevStr) {
  if (!tuevStr) return { c: 'muted', t: 'Unbekannt' };
  const parts = tuevStr.split('/');
  if(parts.length !== 2) return { c: 'muted', t: tuevStr };
  const d = new Date(parseInt(parts[1]), parseInt(parts[0])-1, 1);
  const diff = (d.getTime() - new Date().getTime()) / 86400000;
  if (diff < 0) return { c: 'danger', t: 'Abgelaufen' };
  if (diff < 60) return { c: 'warn', t: 'Bald fällig' };
  return { c: 'ok', t: 'OK' };
}

function timeAgo(ms) {
  if (!ms) return 'Gerade eben';
  const mins = Math.floor((Date.now() - ms) / 60000);
  if (mins < 1) return 'Gerade eben';
  if (mins < 60) return `Vor ${mins} Min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Vor ${hrs} Std`;
  return `Vor ${Math.floor(hrs/24)} Tagen`;
}

function renderApp(direction = 'fade-slide-right') {
  try {
    const views = { dashboard: renderDashboard, garage: renderGarage, fridge: renderFridge, sound: renderSound, crew: renderCrew };
    if (views[currentTab]) {
      contentArea.innerHTML = `<div class="${direction} stagger">${views[currentTab]()}</div>`;
    }
  } catch (e) {
    console.error("Render Error:", e);
    contentArea.innerHTML = `<div style="padding:20px; color:var(--danger);">UI Fehler: ${e.message}</div>`;
  }

  document.querySelectorAll('.nav-item').forEach((i, idx) => {
    if (i.dataset.payload === currentTab) {
      i.classList.add('active');
      const ind = document.getElementById('nav-indicator');
      if(ind) ind.style.transform = `translateX(${idx * 100}%)`;
    } else i.classList.remove('active');
  });

  const pauseOverlay = document.getElementById('pause-overlay');
  if (pauseOverlay) {
    if (currentTab === 'fridge' && !state.settings.shedModuleEnabled) {
      pauseOverlay.innerHTML = `
        <div style="background:rgba(21, 25, 33, 0.95); backdrop-filter:blur(16px); border:1px solid var(--border); padding:32px 24px; border-radius:28px; text-align:center; box-shadow:0 20px 50px rgba(0,0,0,0.6); max-width: 400px; width:100%;">
          <div style="width:72px;height:72px;background:var(--accent-glow);color:var(--accent);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 20px;">
            <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
          </div>
          <h2 style="font-size:22px; color:var(--text); margin-bottom:12px;">Modul pausiert</h2>
          <p class="text-body text-muted" style="margin-bottom:28px;">Aktuell ist kein fester Schuppen aktiv. Das Modul bleibt im Stand-by und alle Daten bleiben erhalten.</p>
          <button class="btn btn-primary w-full" onclick="currentTab='crew'; renderApp(''); setTimeout(()=>document.getElementById('sys-settings').scrollIntoView({behavior:'smooth'}), 300);">In Crew & System aktivieren</button>
        </div>
      `;
      pauseOverlay.className = 'active';
    } else {
      pauseOverlay.className = 'hidden';
      pauseOverlay.innerHTML = '';
    }
  }

  saveState();
}

function renderDashboard() {
  const isOp = state.schuppenStatus === 'OPEN', isW = state.schuppenStatus === 'WORK';
  const c = isOp ? 'ok' : isW ? 'warn' : 'muted';
  const statText = isOp ? 'OFFEN' : isW ? 'AM SCHRAUBEN' : 'ZU';

  let avatars = '';
  if (state.presence && state.presence.length > 0) {
    avatars = '<div style="display:flex; margin-left:12px;">' + state.presence.map(p =>
      `<div title="${p.name} (${p.status})" style="width:40px;height:40px;border-radius:50%;background:var(--${p.status==='here'?'accent':'warn'});display:flex;align-items:center;justify-content:center;color:#fff;font-size:14px;font-weight:700; border:2.5px solid var(--surface); margin-left:-12px; box-shadow:0 2px 8px rgba(0,0,0,0.15);">${p.name.substring(0,2).toUpperCase()}</div>`
    ).join('') + '</div>';
  } else {
    avatars = '<span class="text-small" style="margin-left:12px;">Keiner da...</span>';
  }

  // Sicherer Poll-Zugriff (Tab 1 Crash Fix)
  const poll = state.polls && state.polls.length > 0 ? state.polls[0] : null;
  const totalVotes = poll ? poll.opts.reduce((a,b)=>a+b.v,0) : 0;

  return `
    <header class="flex justify-between items-center mb-6">
      <h1 class="header-title">SCHUPPEN</h1>
      <div data-action="edit-profile" style="width:44px;height:44px;border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;box-shadow:0 4px 12px var(--accent-glow);cursor:pointer;position:relative;overflow:hidden;">
        ${state.user?.avatar ? `<img src="${state.user.avatar}" style="width:100%;height:100%;object-fit:cover;">` : (state.user ? state.user.name.substring(0,2).toUpperCase() : 'ME')}
        <div style="position:absolute;bottom:0;right:0;width:12px;height:12px;background:#fff;border-radius:50%;display:flex;align-items:center;justify-content:center;"><svg width="8" viewBox="0 0 24 24" fill="var(--accent)"><path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></div>
      </div>
    </header>

    <div class="card" style="text-align:center; padding-top:40px; padding-bottom:30px; position:relative; overflow:hidden;">
      <div style="position:absolute; top:50%; left:50%; width:180px; height:180px; background:var(--${c}); border-radius:50%; transform:translate(-50%, -50%); filter:blur(60px); opacity:${isOp||isW?0.15:0}; transition:opacity 0.5s; z-index:0;"></div>

      <div style="position:relative; z-index:1;">
        <h2 style="font-size: 36px; color: var(--${c}); letter-spacing: 2px;">${statText}</h2>
        <div class="text-small" style="margin-top:6px; margin-bottom: 24px;">Seit ${timeAgo(state.statusTime)} von ${state.statusAuthor || 'Crew'}</div>

        <div style="display:flex; background:var(--surface-elevated); border:1px solid var(--border); border-radius:16px; padding:6px; gap:6px; margin-bottom:26px;">
          <button style="flex:1; border-radius:12px; font-weight:700; font-size:14px; min-height:42px; transition:0.3s; ${isOp?'background:var(--ok); color:#fff; box-shadow:0 4px 12px rgba(34,197,94,0.3);':'color:var(--text-muted);'}" onclick="setSchuppenStatus('OPEN')">OFFEN</button>
          <button style="flex:1; border-radius:12px; font-weight:700; font-size:14px; min-height:42px; transition:0.3s; ${isW?'background:var(--warn); color:#fff; box-shadow:0 4px 12px rgba(245,158,11,0.3);':'color:var(--text-muted);'}" onclick="setSchuppenStatus('WORK')">SCHRAUBEN</button>
          <button style="flex:1; border-radius:12px; font-weight:700; font-size:14px; min-height:42px; transition:0.3s; ${!isOp&&!isW?'background:var(--danger); color:#fff; box-shadow:0 4px 12px rgba(239,68,68,0.3);':'color:var(--text-muted);'}" onclick="setSchuppenStatus('CLOSE')">ZU</button>
        </div>

        <button data-action="open-wa-composer" class="btn btn-whatsapp w-full flex items-center justify-center gap-2">
          <svg width="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
          In WhatsApp posten
        </button>
      </div>
    </div>

    <div class="section-title">Anwesenheit</div>
    <div class="card" style="padding:16px;">
      <div style="display:flex; align-items:center; margin-bottom:20px;">
        ${avatars}
      </div>
      <div style="display:flex; gap:10px;">
        <button data-action="checkin" data-payload="here" class="btn btn-secondary" style="font-size:14px; padding:10px;">Bin da</button>
        <button data-action="checkin" data-payload="coming" class="btn btn-secondary" style="font-size:14px; padding:10px;">Komme</button>
        <button data-action="checkin" data-payload="out" class="btn btn-secondary" style="font-size:14px; padding:10px;">Raus</button>
      </div>
    </div>

    <div class="section-title">SPONTAN-UMFRAGE</div>
    <div class="card" style="padding:16px;">
      ${poll ? `
        <h3 style="font-size:16px; margin-bottom:12px;">${poll.q}</h3>
        <div style="display:flex; flex-direction:column; gap:12px;">
          ${poll.opts.map((o, idx) => `
            <div data-action="vote" data-payload="${idx}" style="position:relative; background:var(--surface-elevated); border:1px solid var(--border); padding:16px; border-radius:14px; overflow:hidden; cursor:pointer;">
              <div style="position:absolute; top:0; left:0; bottom:0; width:${totalVotes? (o.v/totalVotes*100):0}%; background:var(--accent-glow); transition:width 0.4s ease;"></div>
              <div style="position:relative; z-index:1; display:flex; justify-content:space-between; font-weight:700; font-size:15px;">
                <span>${o.t}</span><span style="color:var(--accent);">${o.v}</span>
              </div>
            </div>
          `).join('')}
        </div>
      ` : `
        <div style="text-align:center; padding:10px 0;">
          <div class="text-small" style="margin-bottom:16px;">Aktuell läuft keine Umfrage</div>
          <button class="btn btn-secondary w-full" style="border-style:dashed;">+ Neue Umfrage starten</button>
        </div>
      `}
    </div>`;
}

function renderGarage() {
  return `
    <header class="flex justify-between items-center mb-4"><h1 class="header-title">FUHRPARK</h1></header>

    <div class="segmented">
      <button onclick="changeSubTab('garage', 'cars')" class="${subTabGarage==='cars'?'active':''}">Autos</button>
      <button onclick="changeSubTab('garage', 'tools')" class="${subTabGarage==='tools'?'active':''}">Tools</button>
    </div>

    ${subTabGarage === 'cars' ? `
      <div>
        ${state.vehicles.length === 0 ? `
          <div class="card" style="align-items:center; padding:32px 20px;">
            <div class="text-small" style="margin-bottom:16px;">Keine Fahrzeuge hinterlegt</div>
            <button class="btn btn-secondary w-full" style="border-style:dashed;">+ Erstes Auto anlegen</button>
          </div>
        ` : state.vehicles.map(v => {
          const t = getTuevStatus(v.tuev);
          return `
          <div class="card" style="padding:22px;">
            <div class="flex justify-between items-start mb-1">
              <h3 class="card-title">${v.name}</h3>
              <span class="pill ${v.status==='Läuft'?'ok':v.status==='Baustelle'?'danger':'warn'}">${v.status}</span>
            </div>
            <div class="text-small mb-4">${v.owner} • Bj. ${v.year} ${v.plate ? `• <span style="border:1px solid var(--border); padding:2px 6px; border-radius:4px; font-family:monospace; background:#fff; color:#000;">${v.plate}</span>` : ''}</div>

            <div style="display:flex; background:var(--surface-elevated); border-radius:14px; padding:12px; gap:8px;">
              <div style="flex:1; text-align:center; border-right:1px solid var(--border);">
                <div class="text-small">PS</div><div style="font-weight:700; font-size:16px;">${v.ps}</div>
              </div>
              <div style="flex:1; text-align:center; border-right:1px solid var(--border);">
                <div class="text-small">KM</div><div style="font-weight:700; font-size:16px;">${(v.mileage/1000).toFixed(0)}k</div>
              </div>
              <div style="flex:1; text-align:center;">
                <div class="text-small">TÜV</div><div style="font-weight:700; font-size:16px; color:var(--${t.c});">${v.tuev}</div>
              </div>
            </div>
            <button class="btn btn-secondary w-full" style="margin-top:6px;">Tagebuch öffnen</button>
          </div>
        `}).join('')}
      </div>
    ` : `
      <div style="display:flex; flex-direction:column; gap:16px;">
        <button data-action="open-timer" class="card" style="flex-direction:row; align-items:center; padding:18px;">
          <div style="width:52px;height:52px;background:var(--accent-glow);color:var(--accent);border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:24px;">⏱️</div>
          <div style="text-align:left; flex:1; margin-left:16px;">
            <div class="card-title">GPS Sprint Timer</div>
            <div class="text-small">0-100 & 80-120 Durchzug</div>
          </div>
          <svg width="24" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
        </button>

        <button data-action="open-fuel" class="card" style="flex-direction:row; align-items:center; padding:18px;">
          <div style="width:52px;height:52px;background:var(--surface-elevated);border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:24px;">⛽</div>
          <div style="text-align:left; flex:1; margin-left:16px;">
            <div class="card-title">Spritkosten-Teiler</div>
            <div class="text-small">Kosten fair aufteilen</div>
          </div>
          <svg width="24" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
        </button>

        <div class="section-title">OBD2-Fehlercodes</div>
        <div class="card" style="padding:16px;">
          <input type="text" placeholder="Suche (z.B. P0171)..." oninput="obdFilter=this.value.toLowerCase(); renderApp('');" value="${obdFilter}" style="margin-bottom:16px;">
          <div style="display:flex; flex-direction:column; gap:12px; max-height:300px; overflow-y:auto; padding-right:4px;">
            ${obd2codes.filter(c => c.c.toLowerCase().includes(obdFilter) || c.d.toLowerCase().includes(obdFilter)).map(c => `
              <div class="bg-elevated p-4 rounded-xl border">
                <div style="font-weight:700; color:var(--accent); font-size:16px; margin-bottom:4px;">${c.c}</div>
                <div style="font-size:15px; font-weight:600; margin-bottom:6px; line-height:1.3;">${c.d}</div>
                <div class="text-small">Ursache: ${c.u}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `}
  `;
}

function renderFridge() {
  const en = state.settings.shedModuleEnabled;
  return `
    <div style="position:relative; width:100%; height:100%;">
      <div style="filter:${en ? 'none' : 'grayscale(1)'}; opacity:${en ? '1' : '0.25'}; pointer-events:${en ? 'auto' : 'none'}; user-select:${en ? 'auto' : 'none'};">
        <header class="flex justify-between items-center mb-6"><h1 class="header-title">KÜHLSCHRANK</h1></header>
        <div class="card" style="background: linear-gradient(135deg, var(--surface), var(--surface-elevated)); padding:24px;">
          <div class="text-small" style="font-weight:700; margin-bottom:4px;">DEIN DECKEL</div>
          <div class="text-number" style="font-size:42px; color: ${state.balance < 0 ? 'var(--danger)' : 'var(--ok)'}">${state.balance.toFixed(2).replace('.',',')} €</div>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom: 24px;">
          ${(!state.drinks || state.drinks.length === 0) ? `
            <div style="grid-column: 1 / -1; text-align:center; padding:32px 20px;" class="card">
              <div class="text-small" style="margin-bottom:16px;">Kühlschrank ist leer</div>
              <button class="btn btn-secondary w-full" style="border-style:dashed;">+ Getränk anlegen</button>
            </div>
          ` : state.drinks.map(d => `
            <div class="card" style="align-items:center; padding:16px;">
              ${d.stock <= d.min ? '<div class="pill danger" style="position:absolute; top:-10px; right:-10px;">LEER!</div>' : ''}
              <div style="width:70px; height:100px; background:var(--surface-elevated); border-radius:12px; position:relative; overflow:hidden; margin-bottom:14px; display:flex; align-items:flex-end; justify-content:center;">
                <div style="width:100%; background:var(--accent-glow); position:absolute; bottom:0; height:${(d.stock/20)*100}%; transition:height 0.4s;"></div>
                <div class="text-number" style="position:relative; z-index:1; font-size:28px; margin-bottom:10px;">${d.stock}</div>
              </div>
              <div style="font-weight:700; font-size:15px;">${d.name}</div>
              <div class="text-small mb-4">${d.price.toFixed(2)} €</div>
              <div class="flex gap-2 w-full">
                <button data-action="drink" data-payload="${d.id}|-1" class="btn btn-secondary" style="padding:0; font-size:24px;">-</button>
                <button data-action="drink" data-payload="${d.id}|1" class="btn" style="background:var(--accent-glow); color:var(--accent); padding:0; font-size:24px;">+</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>`;
}

function renderSound() {
  const cats = ['Alle', 'Parkplatz', 'Waschbox', 'Tanke', 'Essen', 'Geheimspot'];
  return `
    <header class="flex justify-between items-center mb-4"><h1 class="header-title">SPOTS & CRUISEN</h1></header>
    <div class="segmented" style="margin-bottom: 16px;">
      <button onclick="changeSubTab('spots', 'spots')" class="${subTabSpots==='spots'?'active':''}">Treffpunkte</button>
      <button onclick="changeSubTab('spots', 'music')" class="${subTabSpots==='music'?'active':''}">Auto-Mucke</button>
    </div>

    ${subTabSpots === 'spots' ? `
      <div class="scroll-x-chips">
        ${cats.map(c => `<button onclick="spotsFilter='${c}'; renderApp('');" class="chip ${spotsFilter===c?'active':''}">${c}</button>`).join('')}
      </div>
      <div class="spot-list">
        ${(!state.spots || state.spots.length === 0) ? `
          <div class="card" style="align-items:center; padding:32px 20px;">
            <div class="text-small" style="margin-bottom:16px;">Keine Treffpunkte gespeichert</div>
            <button class="btn btn-secondary w-full" style="border-style:dashed;">+ Neuen Spot anlegen</button>
          </div>
        ` : state.spots.filter(s => spotsFilter==='Alle' || s.cat === spotsFilter).map(s => `
          <div class="card spot-card">
            <div class="spot-header">
              <h3 class="card-title" style="text-transform: none; letter-spacing: normal;">${s.name}</h3>
              <span class="pill">${s.cat}</span>
            </div>
            <div class="spot-address">📍 ${s.address}</div>
            <div class="spot-note">"${s.note}"</div>
            <div class="spot-actions">
              <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.address || s.name)}" target="_blank" class="spot-btn btn-spot-navi">
                <svg width="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg> Navi
              </a>
              <button data-action="share-spot" data-payload="${s.id}" class="spot-btn btn-spot-share">
                <svg width="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg> Treffpunkt
              </button>
            </div>
          </div>
        `).join('')}
        ${(state.spots && state.spots.length > 0) ? `<button class="btn btn-secondary w-full" style="border-style:dashed; margin: 6px 0 16px 0; min-height: 48px;">+ Neuer Spot</button>` : ''}
      </div>
    ` : `
      <div>
        <div class="section-title">CREW PLAYLISTS</div>
        ${(!state.playlists || state.playlists.length === 0) ? `
          <div class="card" style="align-items:center; padding:32px 20px; margin-bottom:16px;">
            <div class="text-small" style="margin-bottom:16px;">Keine Playlists hinterlegt</div>
            <button class="btn btn-secondary w-full" style="border-style:dashed;">+ Playlist hinzufügen</button>
          </div>
        ` : state.playlists.map(p => `
          <a href="${p.url}" target="_blank" class="card" style="flex-direction:row; align-items:center; padding:18px; text-decoration:none;">
            <div style="width:52px;height:52px;background:rgba(29, 185, 84, 0.1);color:#1DB954;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:24px;">🎵</div>
            <div style="flex:1; margin-left:16px;">
              <div class="card-title" style="color:var(--text);">${p.name}</div>
              <div class="text-small" style="color:#1DB954; font-weight:600;">Spotify</div>
            </div>
            <svg width="24" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
          </a>
        `).join('')}
        <div class="section-title">TRACK WUNSCHLISTE</div>
        ${(!state.tracks || state.tracks.length === 0) ? `
          <div class="card" style="align-items:center; padding:32px 20px; margin-bottom:16px;">
            <div class="text-small" style="margin-bottom:16px;">Keine Songwünsche</div>
            <button class="btn btn-secondary w-full" style="border-style:dashed;">+ Track vorschlagen</button>
          </div>
        ` : state.tracks.map(t => `
          <div class="card card-row" style="padding:16px;">
            <div class="text-body" style="font-weight:600;">${t.name}</div>
            <button class="btn btn-secondary" style="flex:none; padding:8px 16px; min-height:0; color:var(--accent);">▲ ${t.votes}</button>
          </div>
        `).join('')}
      </div>
    `}
  `;
}

function renderCrew() {
  return `
    <header class="flex justify-between items-center mb-6"><h1 class="header-title">CREW & SYSTEM</h1></header>

    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <div class="section-title" style="margin:0;">UNSERE GRUPPEN</div>
      <button data-action="edit-links" class="text-accent text-small font-bold" style="padding:4px;">Bearbeiten</button>
    </div>

    <div class="groups-grid">
      <a href="${state.links.whatsapp}" target="_blank" class="group-tile whatsapp-tile">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
        <span>WhatsApp</span>
      </a>
      <a href="${state.links.instagram}" target="_blank" class="group-tile instagram-tile">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
        <span>Instagram</span>
      </a>
      <a href="${state.links.snapchat}" target="_blank" class="group-tile snapchat-tile">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2"/><path d="M21 8.5A2.5 2.5 0 0 0 18.5 6H5.5A2.5 2.5 0 0 0 3 8.5v7.76"/></svg>
        <span>Snapchat</span>
      </a>
    </div>

    <div class="section-title">KOFFERRAUM-HELFER</div>
    <div class="card" style="padding:20px;">
      <button onclick="window.AndroidBridge?window.AndroidBridge.shareText('🚨 Liegengeblieben! Brauche kurz Hilfe/Werkzeug aus dem Kofferraum-Helfer!'):window.open('https://wa.me/?text='+encodeURIComponent('🚨 Liegengeblieben! Brauche kurz Hilfe/Werkzeug aus dem Kofferraum-Helfer!'),'_blank')" class="btn" style="background:rgba(239, 68, 68, 0.1); color:var(--danger); border:1px solid rgba(239, 68, 68, 0.3); margin-bottom:16px; height:50px;">🚨 Pannen-Hilferuf an WhatsApp</button>
      <div style="display:flex; flex-direction:column; gap:10px;">
        ${(!state.trunkHelper || state.trunkHelper.length === 0) ? `
          <div style="text-align:center; padding:10px;">
            <div class="text-small" style="margin-bottom:12px;">Kein Werkzeug registriert</div>
            <button class="btn btn-secondary w-full" style="border-style:dashed; min-height:40px; padding:6px;">+ Eintragen</button>
          </div>
        ` : state.trunkHelper.map(h => `
          <div style="display:flex; justify-content:space-between; align-items:center; background:var(--surface-elevated); padding:12px 16px; border-radius:12px;">
            <span class="text-body" style="font-weight:600;">${h.item}</span><span class="text-small">bei ${h.owner}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="section-title">ZITATE & LEGENDEN</div>
    <div style="display:flex; flex-direction:column;">
        ${(!state.quotes || state.quotes.length === 0) ? `
          <div class="card" style="align-items:center; padding:32px 20px;">
            <div class="text-small" style="margin-bottom:16px;">Noch keine Zitate vorhanden</div>
            <button class="btn btn-secondary w-full" style="border-style:dashed;">+ Spruch hinzufügen</button>
          </div>
        ` : state.quotes.map(q => `
          <div class="card" style="border-left: 4px solid var(--accent); padding:20px;">
            <div class="text-body" style="font-style:italic; margin-bottom:10px;">"${q.text}"</div>
            <div class="flex justify-between items-center">
              <div class="text-small">- ${q.author}, ${q.date}</div>
              <button class="btn btn-secondary" style="padding:8px; min-height:0; flex:none; border-radius:10px;">
                <svg width="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
              </button>
            </div>
          </div>
        `).join('')}
    </div>

    <div class="section-title">SYSTEM</div>
    <div id="sys-settings" class="card" style="padding:0; overflow:hidden;">
      <div class="flex justify-between items-center" style="padding:18px 20px; border-bottom: 1px solid var(--border);">
        <span class="text-body" style="font-weight:600;">Design-Modus</span>
        <select data-action="change-theme" style="width:auto; min-height:36px; padding:6px 32px 6px 12px; background:var(--surface-elevated); border:none; text-align:right;">
          <option value="system" ${state.theme==='system'?'selected':''}>System</option>
          <option value="dark" ${state.theme==='dark'?'selected':''}>Nachtschicht</option>
          <option value="light" ${state.theme==='light'?'selected':''}>Tageslicht</option>
        </select>
      </div>
      <div class="flex justify-between items-center" style="padding:18px 20px; border-bottom: 1px solid var(--border);">
        <span class="text-body" style="font-weight:600;">Schuppen-Modul (Kühlschrank)</span>
        <label style="position:relative; display:inline-block; width:54px; height:30px;">
          <input type="checkbox" data-action="toggle-shed" ${state.settings.shedModuleEnabled ? 'checked' : ''} style="opacity:0; width:0; height:0;">
          <span style="position:absolute; cursor:pointer; top:0; left:0; right:0; bottom:0; background-color:${state.settings.shedModuleEnabled?'var(--ok)':'var(--border)'}; transition:.3s; border-radius:30px;">
            <span style="position:absolute; height:24px; width:24px; left:3px; bottom:3px; background-color:white; transition:.3s; border-radius:50%; transform:translateX(${state.settings.shedModuleEnabled?'24px':'0'}); box-shadow:0 2px 4px rgba(0,0,0,0.2);"></span>
          </span>
        </label>
      </div>
      <div class="flex justify-between items-center" style="padding:18px 20px; border-bottom: 1px solid var(--border);">
        <span class="text-body" style="font-weight:600;">Haptik (Vibration)</span>
        <label style="position:relative; display:inline-block; width:54px; height:30px;">
          <input type="checkbox" data-action="toggle-haptics" ${state.settings.hapticsEnabled ? 'checked' : ''} style="opacity:0; width:0; height:0;">
          <span style="position:absolute; cursor:pointer; top:0; left:0; right:0; bottom:0; background-color:${state.settings.hapticsEnabled?'var(--accent)':'var(--border)'}; transition:.3s; border-radius:30px;">
            <span style="position:absolute; height:24px; width:24px; left:3px; bottom:3px; background-color:white; transition:.3s; border-radius:50%; transform:translateX(${state.settings.hapticsEnabled?'24px':'0'}); box-shadow:0 2px 4px rgba(0,0,0,0.2);"></span>
          </span>
        </label>
      </div>
      <div class="flex justify-between items-center" style="padding:18px 20px; border-bottom: 1px solid var(--border); color:var(--danger); font-weight:600; cursor:pointer;" onclick="logoutFirebase()">
        Cloud-Abmelden (Firebase)
      </div>
      <div class="flex justify-between items-center" style="padding:18px 20px; color:var(--danger); font-weight:600; cursor:pointer;" data-action="reset">
        Alle lokalen Daten löschen (Werkszustand)
      </div>
    </div>

    <div style="text-align:center; margin-top:32px; margin-bottom:12px;">
      <span style="background:var(--accent-glow); color:var(--accent); font-weight:700; font-size:13px; padding:6px 14px; border-radius:14px;">Build v4.1 – Premium Auth</span>
    </div>`;
}

window.changeSubTab = function(t, st) {
  vibrate(10);
  if(t === 'garage') subTabGarage = st;
  if(t === 'spots') subTabSpots = st;
  renderApp('');
};

window.setSchuppenStatus = function(s) {
  vibrate(20);
  state.schuppenStatus = s;
  state.statusAuthor = state.user ? state.user.name : 'Unbekannt';
  state.statusTime = Date.now();
  renderApp('');
};

document.body.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const a = btn.dataset.action, p = btn.dataset.payload;

  if (a === 'nav') {
    if(p === currentTab) return;
    vibrate(10);
    const i1 = tabs.indexOf(currentTab), i2 = tabs.indexOf(p);
    currentTab = p; renderApp(i1 < i2 ? 'fade-slide-left' : 'fade-slide-right');
  }
  else if (a === 'checkin') {
    vibrate(10);
    if (!state.user) return;
    const name = state.user.name;
    state.presence = state.presence.filter(x => x.name !== name);
    if (p !== 'out') state.presence.push({ name, status: p });
    renderApp('');
  }
  else if (a === 'vote') {
    vibrate(10);
    if(state.polls && state.polls[0] && state.polls[0].opts && state.polls[0].opts[parseInt(p)]) {
        state.polls[0].opts[parseInt(p)].v++;
        renderApp('');
    }
  }
  else if (a === 'drink') {
    if(!state.settings.shedModuleEnabled) return;
    const [id, d] = p.split('|');
    const v = parseInt(d);
    const dr = state.drinks.find(x => x.id === id);
    if(dr) {
      vibrate(v>0?10:20);
      if(v<0 && dr.stock>0) state.balance -= dr.price;
      dr.stock = Math.max(0, dr.stock + v);
      renderApp('');
    }
  }
  else if (a === 'reset') {
    if(confirm('Alle lokalen Daten komplett löschen und auf Werkszustand zurücksetzen? Dies kann nicht rückgängig gemacht werden.')) {
        state = {...defaultData};
        saveState();
        renderApp('');
    }
  }
  else if (a === 'open-wa-composer') {
    openSheet(`
      <h2 style="margin-bottom:24px;">WhatsApp Post</h2>

      <div class="text-small" style="margin-bottom:10px; font-weight:600;">AKTUELLER STATUS</div>
      <div class="segmented">
        <button id="wa-s-open" onclick="window.waSetS('OPEN')" class="${state.schuppenStatus==='OPEN'?'active':''}" style="color:var(--ok);">OFFEN</button>
        <button id="wa-s-work" onclick="window.waSetS('WORK')" class="${state.schuppenStatus==='WORK'?'active':''}" style="color:var(--warn);">SCHRAUBEN</button>
        <button id="wa-s-close" onclick="window.waSetS('CLOSE')" class="${state.schuppenStatus==='CLOSE'?'active':''}" style="color:var(--danger);">ZU</button>
      </div>
      <input type="hidden" id="wa-stat-sel" value="${state.schuppenStatus}">

      <div class="text-small" style="margin-bottom:10px; font-weight:600;">AKTION / TEXT</div>
      <input type="text" id="wa-act-in" placeholder="Eigene Aktion eingeben (optional)..." style="margin-bottom:14px;">

      <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:30px;">
        ${['🔧 Schrauben', '🍻 Chillen & Trinken', '🏎️ Projekt', '🍕 Bestellen', '🎮 Zocken', 'Ab jetzt'].map(c => `
          <button onclick="document.getElementById('wa-act-in').value += '${c} '" class="chip">${c}</button>
        `).join('')}
      </div>

      <div class="flex gap-3">
        <button class="btn btn-secondary" onclick="executeWaPost(false)">Text Kopieren</button>
        <button class="btn btn-whatsapp" onclick="executeWaPost(true)">In WhatsApp öffnen</button>
      </div>
    `);
  }
  else if (a === 'edit-links') {
    openSheet(`
      <h2 style="margin-bottom:24px;">Gruppen-Links</h2>

      <div style="display:flex; flex-direction:column; gap:16px; margin-bottom:30px;">
        <div><label class="text-small" style="margin-bottom:6px; display:block;">WhatsApp-Gruppe</label><input type="text" id="link-wa" value="${state.links.whatsapp}"></div>
        <div><label class="text-small" style="margin-bottom:6px; display:block;">Instagram</label><input type="text" id="link-ig" value="${state.links.instagram}"></div>
        <div><label class="text-small" style="margin-bottom:6px; display:block;">Snapchat</label><input type="text" id="link-sc" value="${state.links.snapchat}"></div>
        <div><label class="text-small" style="margin-bottom:6px; display:block;">Discord</label><input type="text" id="link-dc" value="${state.links.discord}"></div>
      </div>

      <div class="flex gap-3">
        <button class="btn btn-secondary" onclick="restoreDefaultLinks()">Standards</button>
        <button class="btn btn-primary" onclick="saveLinks()">Speichern</button>
      </div>
    `);
  }
  else if (a === 'edit-profile') {
    openSheet(`
      <h2 style="margin-bottom:24px; text-align:center;">Mein Profil</h2>

      <div style="display:flex; flex-direction:column; align-items:center; margin-bottom:24px;">
        <div style="width:88px; height:88px; border-radius:50%; background:var(--accent); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:28px; box-shadow:0 4px 16px var(--accent-glow); margin-bottom:16px; position:relative; overflow:hidden;" id="prof-av-preview">
          ${state.user?.avatar ? `<img src="${state.user.avatar}" style="width:100%;height:100%;object-fit:cover;">` : (state.user ? state.user.name.substring(0,2).toUpperCase() : 'ME')}
        </div>
        <div style="display:flex; gap:12px;">
          <label class="btn btn-secondary" style="font-size:13px; padding:8px 16px; cursor:pointer;">
            Bild wählen
            <input type="file" id="prof-img-upload" accept="image/*" style="display:none;" onchange="processAvatarUpload(event)">
          </label>
          ${state.user?.avatar ? `<button class="btn btn-secondary" style="font-size:13px; padding:8px 16px; color:var(--danger);" onclick="document.getElementById('prof-av-preview').innerHTML='${state.user.name.substring(0,2).toUpperCase()}'; window.tempAv = null;">Löschen</button>` : ''}
        </div>
      </div>

      <label class="text-small" style="margin-bottom:6px; display:block;">Spitzname</label>
      <input type="text" id="prof-name" value="${state.user?.name || ''}" style="margin-bottom:16px;">

      <label class="text-small" style="margin-bottom:6px; display:block;">Crew-Rolle</label>
      <select id="prof-role" style="margin-bottom:16px;">
        ${['Chef-Schrauber', 'Fahrer', 'Elektrik & IT', 'Sound-DJ', 'Stammgast'].map(r => `<option value="${r}" ${state.user?.role === r ? 'selected' : ''}>${r}</option>`).join('')}
      </select>

      <label class="text-small" style="margin-bottom:6px; display:block;">Mein Auto / Status</label>
      <input type="text" id="prof-car" value="${state.user?.car || ''}" placeholder="z.B. Vectra C oder Immer am Start" style="margin-bottom:24px;">

      <button class="btn btn-primary w-full" onclick="saveProfile()">Profil speichern</button>
    `);
    window.tempAv = state.user?.avatar || null;
  }
  else if (a === 'share-spot') {
    const s = state.spots.find(x=>x.id==p);
    if(!s) return;
    openSheet(`
      <h2 style="margin-bottom:24px;">Treffpunkt posten</h2>
      <div class="card" style="padding:16px; margin-bottom:24px; background:var(--surface-elevated);">
        <div style="font-weight:700; font-size:18px;">${s.name}</div>
        <div class="text-small">📍 ${s.address}</div>
      </div>

      <div class="text-small" style="margin-bottom:10px; font-weight:600;">UHRZEIT</div>
      <div class="scroll-x" style="margin-bottom:16px;">
        <button onclick="postSpotWa('${s.name}', '${s.address}', 'Ab jetzt')" class="chip">Ab jetzt</button>
        <button onclick="postSpotWa('${s.name}', '${s.address}', '20:00')" class="chip">20:00</button>
        <button onclick="postSpotWa('${s.name}', '${s.address}', '21:00')" class="chip">21:00</button>
        <button onclick="postSpotWa('${s.name}', '${s.address}', 'Spontan')" class="chip">Spontan</button>
      </div>
      <input type="text" id="spot-wa-time" placeholder="Oder Freitext tippen..." style="margin-bottom:24px;">
      <button class="btn btn-whatsapp w-full" onclick="postSpotWa('${s.name}', '${s.address}', document.getElementById('spot-wa-time').value)">In WhatsApp öffnen</button>
    `);
  }
  else if (a === 'open-fuel') {
    openSheet(`
      <h2 style="text-align:center; margin-bottom:24px;">SPRIT-TEILER</h2>
      <div style="display:flex; gap:12px; margin-bottom:16px;">
        <div style="flex:1;"><label class="text-small">Strecke (km)</label><input type="number" id="fuel-km" value="150" oninput="calcFuel()"></div>
        <div style="flex:1;"><label class="text-small">L/100km</label><input type="number" id="fuel-cons" value="8.5" oninput="calcFuel()"></div>
      </div>
      <div style="display:flex; gap:12px; margin-bottom:30px;">
        <div style="flex:1;"><label class="text-small">Preis (€/L)</label><input type="number" id="fuel-p" value="1.85" step="0.01" oninput="calcFuel()"></div>
        <div style="flex:1;"><label class="text-small">Personen</label><input type="number" id="fuel-pers" value="3" min="1" max="5" oninput="calcFuel()"></div>
      </div>
      <div class="card" style="flex-direction:row; justify-content:space-between; align-items:center; background:var(--surface-elevated); margin-bottom:24px; padding:20px;">
        <div><div class="text-small">Gesamtkosten</div><div id="fuel-total" class="text-number" style="font-size:24px;">23.59 €</div></div>
        <div style="text-align:right;"><div class="text-small" style="color:var(--accent); font-weight:700;">Anteil pro Kopf</div><div id="fuel-head" class="text-number" style="font-size:32px; color:var(--accent);">7.86 €</div></div>
      </div>
      <button class="btn btn-whatsapp w-full" onclick="shareFuel()">Abrechnung senden</button>
    `);
    calcFuel();
  }
  else if (a === 'open-timer') {
    openSheet(`
      <h2 style="text-align:center; margin-bottom:24px;">SPRINT TIMER</h2>
      <div class="segmented">
        <button class="active">0-50</button>
        <button>0-100</button>
        <button>80-120</button>
      </div>
      <div style="text-align:center; font-family:var(--font-display); font-size:90px; font-weight:bold; color:var(--accent); margin:20px 0;">0<span style="font-size:24px; color:var(--text);">km/h</span></div>
      <div style="text-align:center; color:var(--text-muted); font-size:15px; margin-bottom:32px;">GPS Suche...</div>
      <button class="btn btn-primary w-full" onclick="closeSheet()">Zurück</button>
    `);
  }
});

document.body.addEventListener('change', e => {
  if (e.target.dataset.action === 'change-theme') { state.theme = e.target.value; applyTheme(); saveState(); }
  else if (e.target.dataset.action === 'toggle-shed') { state.settings.shedModuleEnabled = e.target.checked; saveState(); renderApp(''); }
  else if (e.target.dataset.action === 'toggle-haptics') { state.settings.hapticsEnabled = e.target.checked; saveState(); renderApp(''); }
});

window.processAvatarUpload = function(e) {
  const file = e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = function(ev) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement('canvas');
      const size = Math.min(img.width, img.height);
      canvas.width = 256; canvas.height = 256;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, (img.width-size)/2, (img.height-size)/2, size, size, 0, 0, 256, 256);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      window.tempAv = dataUrl;
      document.getElementById('prof-av-preview').innerHTML = `<img src="${dataUrl}" style="width:100%;height:100%;object-fit:cover;">`;
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
};

window.saveProfile = function() {
  const n = document.getElementById('prof-name').value.trim();
  if(!n) return;
  state.user = {
    name: n,
    role: document.getElementById('prof-role').value,
    car: document.getElementById('prof-car').value.trim(),
    avatar: window.tempAv
  };
  saveState();
  closeSheet();
  renderApp('');
  vibrate(20);
};

window.waSetS = function(s) {
  document.getElementById('wa-stat-sel').value = s;
  document.getElementById('wa-s-open').className = s==='OPEN'?'active':'';
  document.getElementById('wa-s-work').className = s==='WORK'?'active':'';
  document.getElementById('wa-s-close').className = s==='CLOSE'?'active':'';
};

window.executeWaPost = function(openApp) {
  const sRaw = document.getElementById('wa-stat-sel').value;
  const stat = sRaw === 'OPEN' ? 'OFFEN' : sRaw === 'WORK' ? 'AM SCHRAUBEN' : 'ZU';
  const act = document.getElementById('wa-act-in').value.trim();
  const pres = state.presence.map(p => p.name).join(', ');

  let msg = `🚨 Schuppen ist ${stat}!\n`;
  if (act) msg += `Aktion: ${act}\n`;
  if (pres) msg += `Crew vor Ort: ${pres}\n`;

  if (!openApp) {
    navigator.clipboard.writeText(msg).then(() => alert("Kopiert!"));
  } else {
    if (window.AndroidBridge && window.AndroidBridge.shareText) window.AndroidBridge.shareText(msg);
    else window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  }
  closeSheet();
};

window.postSpotWa = function(name, address, time) {
  if(!time) return;
  const msg = `📍 Treffpunkt: ${name}\n⏰ Wann: ${time}\n🗺️ Maps: https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || name)}`;
  if (window.AndroidBridge && window.AndroidBridge.shareText) window.AndroidBridge.shareText(msg);
  else window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  closeSheet();
};

window.calcFuel = function() {
  const km = parseFloat(document.getElementById('fuel-km').value)||0;
  const c = parseFloat(document.getElementById('fuel-cons').value)||0;
  const p = parseFloat(document.getElementById('fuel-p').value)||0;
  const pers = parseInt(document.getElementById('fuel-pers').value)||1;
  const total = (km / 100) * c * p;
  document.getElementById('fuel-total').innerHTML = total.toFixed(2) + ' €';
  document.getElementById('fuel-head').innerHTML = (total / pers).toFixed(2) + ' €';
};
window.shareFuel = function() {
  const head = document.getElementById('fuel-head').innerText;
  const msg = `💸 Ausfahrt Abrechnung\nDein Anteil fürs Spritgeld: ${head}\nBitte per PayPal rüberschieben! 🏎️💨`;
  if (window.AndroidBridge && window.AndroidBridge.shareText) window.AndroidBridge.shareText(msg);
  else window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
};

window.saveLinks = function() {
  state.links.whatsapp = document.getElementById('link-wa').value.trim();
  state.links.instagram = document.getElementById('link-ig').value.trim();
  state.links.snapchat = document.getElementById('link-sc').value.trim();
  state.links.discord = document.getElementById('link-dc').value.trim();
  saveState();
  closeSheet();
  renderApp('');
};

window.restoreDefaultLinks = function() {
  document.getElementById('link-wa').value = defaultData.links.whatsapp;
  document.getElementById('link-ig').value = defaultData.links.instagram;
  document.getElementById('link-sc').value = defaultData.links.snapchat;
  document.getElementById('link-dc').value = defaultData.links.discord;
  vibrate(20);
};

window.finishOnboarding = function() {
  const n = document.getElementById('ob-name').value.trim();
  if(!n) return;
  state.user = { name: n, role: document.getElementById('ob-role').value };
  saveState();
  document.getElementById('onboarding').classList.add('hidden');
  renderApp('');
};

function init() {
  applyTheme();

  const s = document.getElementById('splash');
  const txt = "SCHUPPENWERKSTATT";
  const el = document.getElementById('splash-typing');
  let i = 0;

  function typeChar() {
    if (i < txt.length) {
      el.textContent += txt.charAt(i);
      i++;
      setTimeout(typeChar, 55 + Math.random() * 55);
    } else {
      document.getElementById('splash-cursor').style.animation = 'none';
      document.getElementById('splash-cursor').style.opacity = '1';
      document.getElementById('splash-subtitle').classList.add('show');
      document.getElementById('splash-loader').classList.add('show');
      document.getElementById('splash-loader-fill').style.width = '100%';

      const startApp = () => {
        s.style.display = 'none';
        document.getElementById('app').style.display = 'flex';
        initFirebase();
        if(!state.user) document.getElementById('onboarding').classList.remove('hidden');
        renderApp();
      };
      setTimeout(() => {
        s.style.opacity = '0'; s.style.transform = 'scale(1.1)';
        setTimeout(startApp, 400);
      }, 1000);
    }
  }

  setTimeout(typeChar, 600);
}
init();