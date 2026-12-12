const DB_KEY = 'schuppenwerkstatt_local_v4';
const BOOT_CACHE_KEY = 'schuppen_boot_cache_v1';
const PUSH_WORKER_URL = 'https://schuppen-push.rotpilzlpt.workers.dev';
const VAPID_PUBLIC_KEY = 'BP5WK6QarOeKgLxE1k3FN7WnfCupuAmiA3pgepQzWRH2-87DAxorzjZyeX2lH3ZMu2OUYcwH9pBbKSyPDAjTiZo';
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyA7rx2ioY8ekBAdaJ2xdBlI63Tsz5JC5Ps",
  authDomain: "schubbnwerkstatt.firebaseapp.com",
  databaseURL: "https://schubbnwerkstatt-default-rtdb.firebaseio.com",
  projectId: "schubbnwerkstatt",
  storageBucket: "schubbnwerkstatt.firebasestorage.app",
  messagingSenderId: "1064153047044",
  appId: "1:1064153047044:web:5f82c2ad2b002027bf9551"
};

let db, auth;
let unsubscribeList = [];
let userDocListener = null;
let isAuthLoading = false;
let authMode = 'login';
let syncedFcmToken = null;
let lastPushDebug = '';
let autoPushTried = false;

const DEFAULT_GROUP_LINKS = {
  whatsapp: 'https://chat.whatsapp.com/FGbk0q0kjmhDI9UXSt4TMg?s=cl&p=a&iam=2',
  instagram: 'https://ig.me/j/Aba2upRTlMZi1d6g/',
  snapchat: 'https://snapchat.com/t/zl8CtdS1',
  discord: ''
};

let localState = JSON.parse(localStorage.getItem(DB_KEY)) || { theme: 'dark', hapticsEnabled: true };
function saveLocalState() { localStorage.setItem(DB_KEY, JSON.stringify(localState)); }

let live = {
  currentUser: null,
  hubStatus: { state: 'closed', updatedBy: '', updatedByUid: '', updatedAt: 0 },
  adminSettings: { shedModuleEnabled: false, groupLinks: { ...DEFAULT_GROUP_LINKS }, rules: [] },
  users: [], polls: [], vehicles: [], sprintRuns: [], spots: [], playlists: [],
  songRequests: [], trunkGear: [], quotes: [], fridgeItems: [], cashEntries: [], shoppingItems: []
};

// Check Boot Cache
let bootCache = null;
try { bootCache = JSON.parse(localStorage.getItem(BOOT_CACHE_KEY)); } catch(e) {}
if (bootCache && bootCache.currentUser && (bootCache.currentUser.role === 'admin' || bootCache.currentUser.role === 'member')) {
  live.currentUser = bootCache.currentUser;
  live.hubStatus = bootCache.hubStatus || live.hubStatus;
  live.adminSettings = bootCache.adminSettings || live.adminSettings;
  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('approval-gate-screen').classList.add('hidden');
    document.getElementById('app').style.display = 'flex';
    renderApp('');
  });
}

function updateBootCache() {
  if (live.currentUser && (live.currentUser.role === 'admin' || live.currentUser.role === 'member')) {
    localStorage.setItem(BOOT_CACHE_KEY, JSON.stringify({
      currentUser: live.currentUser,
      hubStatus: live.hubStatus,
      adminSettings: live.adminSettings
    }));
  } else {
    localStorage.removeItem(BOOT_CACHE_KEY);
  }
}

// UI State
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

window.showToast = function(msg, type = 'error') {
  const container = document.getElementById('toast-container');
  if(!container) return;
  const toast = document.createElement('div');
  toast.style.background = type === 'error' ? 'var(--danger)' : 'var(--ok)';
  toast.style.color = '#fff';
  toast.style.padding = '12px 24px';
  toast.style.borderRadius = '30px';
  toast.style.fontWeight = 'bold';
  toast.style.boxShadow = '0 4px 12px rgba(0,0,0,0.3)';
  toast.innerText = msg;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
};

function vibrate(ms) {
  if (!localState.hapticsEnabled) return;
  if (window.AndroidBridge && window.AndroidBridge.vibrate) window.AndroidBridge.vibrate(ms);
  else if (navigator.vibrate) navigator.vibrate(ms);
}

function isAdmin() { return live.currentUser && live.currentUser.role === 'admin'; }

function initFirebase() {
  if (!window.firebase) { setTimeout(initFirebase, 100); return; }
  if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
  db = firebase.firestore();
  auth = firebase.auth();

  auth.onAuthStateChanged(user => {
    if (user) {
      document.getElementById('auth-modal').classList.add('hidden');
      setAuthLoading(false);
      if (userDocListener) userDocListener();
      userDocListener = db.collection('users').doc(user.uid).onSnapshot(doc => {
        if (doc.exists) {
          live.currentUser = { id: doc.id, ...doc.data() };
          checkApprovalState();

          if (isApproved() && !syncedFcmToken) {
              if (window.AndroidBridge && window.AndroidBridge.getFcmToken) {
                  const t = window.AndroidBridge.getFcmToken();
                  if (t) saveFcmTokenToFirestore(t);
              } else if (!window.AndroidBridge && 'Notification' in window && Notification.permission === 'granted' && !localStorage.getItem('schuppen_web_fcm_token') && !autoPushTried) {
                  autoPushTried = true;
                  window.enablePushNotifications();
              }
          }
        } else {
          // If no doc, log out or show approval gate
          showToast('Kein Profil gefunden.', 'error');
          localStorage.removeItem(BOOT_CACHE_KEY);
          auth.signOut();
        }
      }, err => showToast('User-Sync Fehler: ' + err.message, 'error'));
    } else {
      document.getElementById('auth-modal').classList.remove('hidden');
      document.getElementById('approval-gate-screen').classList.add('hidden');
      document.getElementById('app').style.display = 'none';
      stopAppListeners();
      live.currentUser = null;
      localStorage.removeItem(BOOT_CACHE_KEY);
    }
  });
}

function isPushActiveOnThisDevice() {
    if (window.AndroidBridge && window.AndroidBridge.getFcmToken) {
        const nativeToken = window.AndroidBridge.getFcmToken();
        const existing = Array.isArray(live.currentUser?.fcmTokens) ? live.currentUser.fcmTokens : [];
        return !!nativeToken && (existing.includes(nativeToken) || syncedFcmToken === nativeToken);
    } else {
        return ('Notification' in window) && Notification.permission === 'granted' && !!localStorage.getItem('schuppen_web_fcm_token');
    }
}

function showPushPromptBannerIfNeeded() {
    if (window.AndroidBridge) return; // Nicht auf Android
    if (isPushActiveOnThisDevice()) return; // Schon aktiv
    if (sessionStorage.getItem('push_banner_dismissed') === '1') return; // Weggeklickt
    if (document.getElementById('push-prompt-banner')) return; // Schon da

    const banner = document.createElement('div');
    banner.id = 'push-prompt-banner';
    banner.style.cssText = `
        position: fixed;
        bottom: 90px; /* Über Bottom Nav */
        left: 16px;
        right: 16px;
        background: var(--surface-elevated);
        border: 2px solid var(--accent);
        border-radius: 16px;
        padding: 16px;
        z-index: 8000;
        box-shadow: 0 10px 30px rgba(0,0,0,0.5);
        display: flex;
        flex-direction: column;
        gap: 12px;
        animation: slideUp 0.4s ease-out;
    `;
    banner.innerHTML = `
        <div>
            <div style="font-weight: 700; font-size: 16px; color: var(--accent); margin-bottom: 4px;">🔔 Push aktivieren</div>
            <div style="font-size: 14px; color: var(--text); line-height: 1.4;">Erhalte sofort eine Nachricht auf dem Sperrbildschirm, wenn der Schuppen offen ist.</div>
        </div>
        <div style="display: flex; gap: 8px;">
            <button class="btn btn-primary" style="flex: 1; padding: 10px;" onclick="window.enablePushNotifications()">Aktivieren</button>
            <button class="btn btn-secondary" style="flex: 1; padding: 10px;" onclick="sessionStorage.setItem('push_banner_dismissed','1'); document.getElementById('push-prompt-banner')?.remove();">Später</button>
        </div>
    `;

    const style = document.createElement('style');
    style.textContent = `@keyframes slideUp { from { transform: translateY(100px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }`;
    document.head.appendChild(style);

    document.body.appendChild(banner);
}

function checkApprovalState() {
  if(!live.currentUser) return;
  const role = live.currentUser.role;
  const gate = document.getElementById('approval-gate-screen');
  const app = document.getElementById('app');
  const title = document.getElementById('approval-title');
  const info = document.getElementById('approval-user-info');

  if (role === 'admin' || role === 'member') {
    gate.classList.add('hidden');
    app.style.display = 'flex';
    updateBootCache();
    if(unsubscribeList.length === 0) startAppListeners();
    scheduleRender();
    showPushPromptBannerIfNeeded();
  } else {
    gate.classList.remove('hidden');
    app.style.display = 'none';
    stopAppListeners();
    localStorage.removeItem(BOOT_CACHE_KEY);
    info.innerText = `${live.currentUser.name} (${live.currentUser.email})`;
    if (role === 'rejected') {
      title.innerText = 'ZUGANG ABGELEHNT';
      title.style.color = 'var(--danger)';
    } else {
      title.innerText = 'WARTE AUF FREISCHALTUNG';
      title.style.color = 'var(--warn)';
    }
  }
}

let crewListenersActive = false;

function stopAppListeners() {
  unsubscribeList.forEach(unsub => unsub());
  unsubscribeList = [];
  crewListenersActive = false;
}

function startAppListeners() {
  if (crewListenersActive) return;
  crewListenersActive = true;
  stopAppListeners();
  crewListenersActive = true;
  const listenDoc = (path, cb) => {
    const parts = path.split('/');
    unsubscribeList.push(db.collection(parts[0]).doc(parts[1]).onSnapshot(doc => {
      if(doc.exists) cb({ id: doc.id, ...doc.data() });
    }, err => showToast('Sync Fehler (' + path + '): ' + (err.code||err.message), 'error')));
  };
  const listenCol = (col, sortField, arrName) => {
    let q = db.collection(col);
    if(sortField) q = q.orderBy(sortField, 'desc');
    unsubscribeList.push(q.onSnapshot(snap => {
      live[arrName] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      scheduleRender();
    }, err => showToast('Sync Fehler (' + col + '): ' + (err.code||err.message), 'error')));
  };

  listenDoc('config/hubStatus', data => { live.hubStatus = data; updateBootCache(); scheduleRender(); });
  listenDoc('config/adminSettings', data => {
    live.adminSettings = {
      ...live.adminSettings,
      ...data,
      shedModuleEnabled: Boolean(data.shedModuleEnabled),
      groupLinks: { ...DEFAULT_GROUP_LINKS, ...(data.groupLinks || data.links || {}) },
      rules: Array.isArray(data.rules) ? data.rules : []
    };
    updateBootCache();
    scheduleRender();
  });
  listenCol('users', 'createdAt', 'users');
  listenCol('polls', 'createdAt', 'polls');
  listenCol('vehicles', 'createdAt', 'vehicles');
  listenCol('sprintRuns', 'createdAt', 'sprintRuns');
  listenCol('spots', 'createdAt', 'spots');
  listenCol('playlists', 'createdAt', 'playlists');
  listenCol('songRequests', 'createdAt', 'songRequests');
  listenCol('trunkGear', 'createdAt', 'trunkGear');
  listenCol('quotes', 'createdAt', 'quotes');
  listenCol('fridgeItems', 'name', 'fridgeItems');
  listenCol('cashEntries', 'createdAt', 'cashEntries');
  listenCol('shoppingItems', 'createdAt', 'shoppingItems');
}

// Data Helpers
async function fireAdd(col, data) {
  try {
    data.createdByUid = live.currentUser.id;
    data.createdBy = live.currentUser.name;
    data.createdAt = Date.now();
    data.updatedAt = Date.now();
    await db.collection(col).add(data);
    showToast('Erfolgreich hinzugefügt', 'ok');
  } catch(e) { showToast('Sync-Fehler: ' + (e.code||e.message), 'error'); }
}
async function fireUpdate(col, docId, data) {
  try {
    data.updatedAt = Date.now();
    await db.collection(col).doc(docId).update(data);
    showToast('Erfolgreich aktualisiert', 'ok');
  } catch(e) { showToast('Sync-Fehler: ' + (e.code||e.message), 'error'); }
}
async function fireDelete(col, docId) {
  try {
    await db.collection(col).doc(docId).delete();
    showToast('Erfolgreich gelöscht', 'ok');
  } catch(e) { showToast('Sync-Fehler: ' + (e.code||e.message), 'error'); }
}

// Auth UI Logic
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
  if (!email || !pass) { showAuthError('auth/invalid-email'); return; }
  setAuthLoading(true);
  try {
    if (authMode === 'login') {
      await auth.signInWithEmailAndPassword(email, pass);
    } else {
      const name = document.getElementById('auth-name').value.trim();
      if (!name) throw { code: 'auth/invalid-name', message: 'Bitte Spitzname eingeben' };
      const cred = await auth.createUserWithEmailAndPassword(email, pass);
      await db.collection('users').doc(cred.user.uid).set({
        uid: cred.user.uid, name: name, email: email,
        role: 'pending', crewTitle: 'Anwärter', carLabel: '',
        avatarColor: '#FF6B00', avatarDataUrl: '', presenceStatus: 'out',
        createdAt: Date.now(), updatedAt: Date.now()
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
  if (!email) { showAuthError('auth/invalid-email'); return; }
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
    stopAppListeners();
    if(userDocListener) userDocListener();
    localStorage.removeItem(BOOT_CACHE_KEY);
    syncedFcmToken = null;
    auth.signOut();
  }
};

// UI Utils
function applyTheme() {
  const root = document.documentElement;
  const meta = document.getElementById('theme-color-meta');
  let t = localState.theme === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : localState.theme;
  root.className = t;
  meta.setAttribute('content', t === 'dark' ? '#0C0E12' : '#EEF1F5');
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

if(sheetOverlay) {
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
}

function timeAgo(ms) {
  if (!ms) return 'Gerade eben';
  const mins = Math.floor((Date.now() - ms) / 60000);
  if (mins < 1) return 'Gerade eben';
  if (mins < 60) return `Vor ${mins} Min.`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Vor ${hrs} Std.`;
  return `Vor ${Math.floor(hrs/24)} Tg.`;
}

// Goto Admin Center
window.goToAdminCenter = function() {
  if (!isAdmin()) return;
  currentTab = 'crew';
  document.getElementById('pause-overlay').classList.add('hidden');
  renderApp('');
  setTimeout(() => {
    const ac = document.getElementById('admin-center-card');
    if(ac) ac.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 120);
};

// Rendering
const contentArea = document.getElementById('content');
let renderScheduled = false;

window.scheduleRender = function() {
  if(renderScheduled) return;
  renderScheduled = true;
  requestAnimationFrame(() => {
    // Unterdrücke Re-Render, wenn ein Input/Textarea aktiv ist, um Tipp-Unterbrechungen zu vermeiden
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) {
        renderScheduled = false;
        return;
    }
    renderApp('');
    renderScheduled = false;
  });
};

function canEditVehicle(car) {
  return isAdmin() || (!!car?.ownerUid && car.ownerUid === live.currentUser?.id);
}

function renderApp(direction = '') {
  if(!live.currentUser) return;
  try {
    const views = { dashboard: renderDashboard, garage: renderGarage, fridge: renderFridge, sound: renderSound, crew: renderCrew };
    if (views[currentTab]) {
      const cls = direction ? `${direction} stagger` : '';
      contentArea.innerHTML = `<div class="${cls}">${views[currentTab]()}</div>`;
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
    if (currentTab === 'fridge' && !live.adminSettings.shedModuleEnabled) {
      let innerBtn = isAdmin()
        ? `<button class="btn btn-primary w-full" onclick="window.goToAdminCenter()">In Admin-Zentrale aktivieren</button>`
        : `<button class="btn btn-secondary w-full" style="pointer-events:none;">🔒 Freischaltung nur durch Admins</button>`;

      pauseOverlay.innerHTML = `
        <div style="background:rgba(21, 25, 33, 0.95); backdrop-filter:blur(16px); border:1px solid var(--border); padding:32px 24px; border-radius:28px; text-align:center; box-shadow:0 20px 50px rgba(0,0,0,0.6); max-width: 400px; width:100%;">
          <div style="width:72px;height:72px;background:var(--accent-glow);color:var(--accent);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 20px;">
            <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
          </div>
          <h2 style="font-size:22px; color:var(--text); margin-bottom:12px;">Modul pausiert</h2>
          <p class="text-body text-muted" style="margin-bottom:28px;">Aktuell ist kein fester Schuppen aktiv. Das Modul bleibt im Stand-by.</p>
          ${innerBtn}
        </div>
      `;
      pauseOverlay.className = 'active';
    } else {
      pauseOverlay.className = 'hidden';
      pauseOverlay.innerHTML = '';
    }
  }
}

function renderDashboard() {
  const hs = live.hubStatus.state || 'closed';
  const isOp = hs === 'open', isW = hs === 'work';
  const c = isOp ? 'ok' : isW ? 'warn' : 'muted';
  const statText = isOp ? 'OFFEN' : isW ? 'AM SCHRAUBEN' : 'ZU';

  const presentUsers = live.users.filter(u => u.presenceStatus === 'here' || u.presenceStatus === 'omw');
  let avatars = '';
  if (presentUsers.length > 0) {
    avatars = '<div style="display:flex; flex-wrap:wrap; gap:12px; margin-left:12px;">' + presentUsers.map(p => {
      const img = p.avatarDataUrl || p.avatar;
      const bColor = p.presenceStatus === 'here' ? 'var(--ok)' : 'var(--warn)';
      const inner = img ? `<img src="${img}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">` : p.name.substring(0,2).toUpperCase();
      return `<div data-action="view-profile" data-payload="${p.id || p.uid}" style="display:flex; flex-direction:column; align-items:center; width:48px; cursor:pointer;">
        <div title="${p.name} (${p.presenceStatus})" style="width:44px;height:44px;border-radius:50%;background:${p.avatarColor||'var(--accent)'};display:flex;align-items:center;justify-content:center;color:#fff;font-size:14px;font-weight:700; border:2.5px solid ${bColor}; box-shadow:0 2px 8px rgba(0,0,0,0.15); position:relative;">
          ${inner}
          <div style="position:absolute; bottom:-2px; right:-2px; width:12px; height:12px; background:${bColor}; border-radius:50%; border:2px solid var(--surface);"></div>
        </div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:4px; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${p.name}</div>
      </div>`;
    }).join('') + '</div>';
  } else {
    avatars = '<span class="text-small" style="margin-left:12px;">Keiner da...</span>';
  }

  const myUid = auth?.currentUser?.uid || live.currentUser?.id || live.currentUser?.uid;
  const poll = live.polls && live.polls.length > 0 ? live.polls[0] : null;
  let totalVotes = 0;
  if(poll && poll.votes) {
      totalVotes = Object.keys(poll.votes).length;
  }
  const myVote = (poll && poll.votes && myUid) ? poll.votes[myUid] : undefined;
  const myAvatarUrl = live.currentUser.avatarDataUrl || live.currentUser.avatar;
  const myAvatar = myAvatarUrl ? `<img src="${myAvatarUrl}" style="width:100%;height:100%;object-fit:cover;">` : live.currentUser.name.substring(0,2).toUpperCase();

  return `
    <header class="flex justify-between items-center mb-6">
      <h1 class="header-title">SCHUPPEN</h1>
      <div data-action="edit-profile" style="width:44px;height:44px;border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;box-shadow:0 4px 12px var(--accent-glow);cursor:pointer;position:relative;overflow:hidden;">
        ${myAvatar}
        <div style="position:absolute;bottom:0;right:0;width:12px;height:12px;background:#fff;border-radius:50%;display:flex;align-items:center;justify-content:center;"><svg width="8" viewBox="0 0 24 24" fill="var(--accent)"><path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></div>
      </div>
    </header>

    <div class="card" style="text-align:center; padding-top:40px; padding-bottom:30px; position:relative; overflow:hidden;">
      <div style="position:absolute; top:50%; left:50%; width:180px; height:180px; background:var(--${c}); border-radius:50%; transform:translate(-50%, -50%); filter:blur(60px); opacity:${isOp||isW?0.15:0}; transition:opacity 0.5s; z-index:0;"></div>
      <div style="position:relative; z-index:1;">
        <h2 style="font-size: 36px; color: var(--${c}); letter-spacing: 2px;">${statText}</h2>
        <div class="text-small" style="margin-top:6px; margin-bottom: 24px;">${timeAgo(live.hubStatus.updatedAt)} von ${live.hubStatus.updatedBy || 'Crew'}</div>
        ${isAdmin() ? `
        <div style="display:flex; background:var(--surface-elevated); border:1px solid var(--border); border-radius:16px; padding:6px; gap:6px; margin-bottom:26px;">
          <button style="flex:1; border-radius:12px; font-weight:700; font-size:14px; min-height:42px; transition:0.3s; ${isOp?'background:var(--ok); color:#fff; box-shadow:0 4px 12px rgba(34,197,94,0.3);':'color:var(--text-muted);'}" onclick="setSchuppenStatus('open')">OFFEN</button>
          <button style="flex:1; border-radius:12px; font-weight:700; font-size:14px; min-height:42px; transition:0.3s; ${isW?'background:var(--warn); color:#fff; box-shadow:0 4px 12px rgba(245,158,11,0.3);':'color:var(--text-muted);'}" onclick="setSchuppenStatus('work')">SCHRAUBEN</button>
          <button style="flex:1; border-radius:12px; font-weight:700; font-size:14px; min-height:42px; transition:0.3s; ${!isOp&&!isW?'background:var(--danger); color:#fff; box-shadow:0 4px 12px rgba(239,68,68,0.3);':'color:var(--text-muted);'}" onclick="setSchuppenStatus('closed')">ZU</button>
        </div>
        ` : `
        <div class="text-small" style="margin-bottom:26px; padding:8px; background:var(--surface-elevated); border-radius:8px; display:inline-block; opacity:0.8;">🔒 Status wird von Admins verwaltet</div>
        `}
        <button data-action="open-wa-composer" class="btn btn-whatsapp w-full flex items-center justify-center gap-2">
          <svg width="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
          In WhatsApp posten
        </button>
      </div>
    </div>

    <div class="section-title">Anwesenheit</div>
    <div class="card" style="padding:16px;">
      <div style="display:flex; align-items:center; margin-bottom:20px;">${avatars}</div>
      <div style="display:flex; gap:10px;">
        <button onclick="updatePresence('here')" class="btn btn-secondary" style="font-size:14px; padding:10px; ${live.currentUser.presenceStatus==='here'?'background:var(--surface-elevated); border-color:var(--accent); color:var(--accent);':''}">Bin da</button>
        <button onclick="updatePresence('omw')" class="btn btn-secondary" style="font-size:14px; padding:10px; ${live.currentUser.presenceStatus==='omw'?'background:var(--surface-elevated); border-color:var(--warn); color:var(--warn);':''}">Komme</button>
        <button onclick="updatePresence('out')" class="btn btn-secondary" style="font-size:14px; padding:10px; ${live.currentUser.presenceStatus==='out'?'background:var(--surface-elevated); border-color:var(--text-muted); color:var(--text-muted);':''}">Raus</button>
      </div>
    </div>

    <div class="section-title">SPONTAN-UMFRAGE</div>
    <div class="card" style="padding:16px;">
      ${poll ? `
        <h3 style="font-size:16px; margin-bottom:12px;">${poll.q}</h3>
        <div style="display:flex; flex-direction:column; gap:12px;">
          ${poll.opts.map((o, idx) => {
            let optVotes = 0;
            if(poll.votes) Object.values(poll.votes).forEach(v => { if(Number(v)===idx) optVotes++; });
            const isMyChoice = (myVote !== undefined && Number(myVote) === idx);
            const pct = totalVotes ? Math.round((optVotes / totalVotes) * 100) : 0;
            return `
            <div data-action="vote-poll" data-poll-id="${poll.id}" data-option-idx="${idx}" style="position:relative; background:var(--surface-elevated); border:1px solid ${isMyChoice ? 'var(--accent)' : 'var(--border)'}; padding:16px; border-radius:14px; overflow:hidden; cursor:pointer;">
              <div style="position:absolute; top:0; left:0; bottom:0; width:${pct}%; background:${isMyChoice ? 'var(--accent-glow)' : 'rgba(255,255,255,0.05)'}; transition:width 0.4s ease;"></div>
              <div style="position:relative; z-index:1; display:flex; justify-content:space-between; font-weight:700; font-size:15px;">
                <span>${isMyChoice ? '✓ ' : ''}${o}</span><span style="color:${isMyChoice ? 'var(--accent)' : 'var(--text-muted)'};">${optVotes} (${pct}%)</span>
              </div>
            </div>`;
          }).join('')}
        </div>
        ${(isAdmin() || (poll.createdByUid && poll.createdByUid === live.currentUser?.id)) ? `
          <button data-action="del-poll" data-payload="${poll.id}" class="btn btn-secondary w-full" style="margin-top:14px; color:var(--danger); border-color:rgba(239,68,68,0.35);">Umfrage beenden & löschen</button>
        ` : ''}
      ` : `
        <div style="text-align:center; padding:10px 0;">
          <div class="text-small" style="margin-bottom:16px;">Aktuell läuft keine Umfrage</div>
        </div>
      `}
      ${isAdmin() ? `<button class="btn btn-secondary w-full" style="margin-top:16px; border-style:dashed;" onclick="openPollForm()">+ Neue Umfrage</button>` : ''}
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
        ${live.vehicles.length === 0 ? `
          <div class="card" style="align-items:center; padding:32px 20px;">
            <div class="text-small">Noch keine Fahrzeuge hinterlegt</div>
          </div>
        ` : live.vehicles.map(v => {
          let tc='ok', tt='OK';
          if(v.tuev){
             const parts = v.tuev.split('/');
             if(parts.length === 2) {
               const diff = (new Date(parseInt(parts[1]), parseInt(parts[0])-1, 1).getTime() - Date.now()) / 86400000;
               if(diff < 0) { tc='danger'; tt='Abgelaufen'; }
               else if(diff < 60) { tc='warn'; tt='Bald fällig'; }
             }
          }
          let ownerHtml = `<div class="text-small mb-4">${v.owner} • Bj. ${v.year} ${v.plate ? `• <span style="border:1px solid var(--border); padding:2px 6px; border-radius:4px; font-family:monospace; background:#fff; color:#000;">${v.plate}</span>` : ''}</div>`;
          if (v.ownerUid) {
            const ownerUser = live.users.find(u => u.id === v.ownerUid);
            if (ownerUser) {
              const miniAv = ownerUser.avatarDataUrl || ownerUser.avatar
                ? `<img src="${ownerUser.avatarDataUrl || ownerUser.avatar}" style="width:100%;height:100%;object-fit:cover;">`
                : ownerUser.name.substring(0,2).toUpperCase();
              ownerHtml = `
                <div class="text-small mb-4" style="display:flex; align-items:center; gap:6px;">
                  <div data-action="view-profile" data-payload="${ownerUser.id}" style="display:flex; align-items:center; gap:6px; background:var(--surface-elevated); padding:2px 8px 2px 2px; border-radius:12px; cursor:pointer; border:1px solid var(--border);">
                    <div style="width:20px;height:20px;border-radius:50%;background:${ownerUser.avatarColor||'var(--accent)'};color:#fff;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:700;overflow:hidden;">${miniAv}</div>
                    <span style="font-weight:600; color:var(--text);">${ownerUser.name}</span>
                    <span style="color:var(--text-muted); font-size:14px; margin-left:2px;">›</span>
                  </div>
                  <span>• Bj. ${v.year} ${v.plate ? `• <span style="border:1px solid var(--border); padding:2px 6px; border-radius:4px; font-family:monospace; background:#fff; color:#000;">${v.plate}</span>` : ''}</span>
                </div>
              `;
            }
          }

          return `
          <div class="card" style="padding:22px; position:relative;">
            ${canEditVehicle(v) ? `<div style="position:absolute; top:12px; right:12px; display:flex; gap:6px;">
               <button onclick="openVehicleForm('${v.id}')" style="background:var(--surface-elevated);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:6px;"><svg width="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>
               ${isAdmin() ? `<button onclick="deleteVehicle('${v.id}')" style="background:var(--surface-elevated);border:1px solid var(--border);color:var(--danger);border-radius:8px;padding:6px;"><svg width="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>` : ''}
            </div>` : ''}
            <div class="flex justify-between items-start mb-1" style="${canEditVehicle(v)?'padding-right:70px;':''}">
              <h3 class="card-title">${v.name}</h3>
              <span class="pill ${v.status==='Läuft'?'ok':v.status==='Baustelle'?'danger':'warn'}">${v.status}</span>
            </div>
            ${ownerHtml}
            <div style="display:flex; background:var(--surface-elevated); border-radius:14px; padding:12px; gap:8px;">
              <div style="flex:1; text-align:center; border-right:1px solid var(--border);">
                <div class="text-small">PS</div><div style="font-weight:700; font-size:16px;">${v.ps}</div>
              </div>
              <div style="flex:1; text-align:center; border-right:1px solid var(--border);">
                <div class="text-small">KM</div><div style="font-weight:700; font-size:16px;">${v.mileage? (v.mileage/1000).toFixed(0)+'k' : '-'}</div>
              </div>
              <div style="flex:1; text-align:center;">
                <div class="text-small">TÜV</div><div style="font-weight:700; font-size:16px; color:var(--${tc});">${v.tuev||tt}</div>
              </div>
            </div>
          </div>
        `}).join('')}
        ${isAdmin() ? `<button class="btn btn-secondary w-full" style="border-style:dashed; margin-top:16px;" onclick="openVehicleForm()">+ Auto hinzufügen</button>` : ''}
      </div>
    ` : `
      <div style="display:flex; flex-direction:column; gap:16px;">
        <button data-action="open-timer" class="card" style="flex-direction:row; align-items:center; padding:18px;">
          <div style="width:52px;height:52px;background:var(--accent-glow);color:var(--accent);border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:24px;">⏱️</div>
          <div style="text-align:left; flex:1; margin-left:16px;">
            <div class="card-title">GPS Sprint Timer</div><div class="text-small">0-100 & 80-120 Durchzug</div>
          </div>
        </button>
        <button data-action="open-fuel" class="card" style="flex-direction:row; align-items:center; padding:18px;">
          <div style="width:52px;height:52px;background:var(--surface-elevated);border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:24px;">⛽</div>
          <div style="text-align:left; flex:1; margin-left:16px;">
            <div class="card-title">Spritkosten-Teiler</div><div class="text-small">Kosten fair aufteilen</div>
          </div>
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
  const en = live.adminSettings.shedModuleEnabled;
  const balance = live.cashEntries.filter(c => c.createdByUid === live.currentUser.id).reduce((acc, c) => acc + c.amount, 0);
  return `
    <div style="position:relative; width:100%; height:100%;">
      <div style="filter:${en ? 'none' : 'grayscale(1)'}; opacity:${en ? '1' : '0.25'}; pointer-events:${en ? 'auto' : 'none'}; user-select:${en ? 'auto' : 'none'};">
        <header class="flex justify-between items-center mb-6"><h1 class="header-title">KÜHLSCHRANK</h1></header>
        <div class="card" style="background: linear-gradient(135deg, var(--surface), var(--surface-elevated)); padding:24px;">
          <div class="text-small" style="font-weight:700; margin-bottom:4px;">DEIN DECKEL</div>
          <div class="text-number" style="font-size:42px; color: ${balance < 0 ? 'var(--danger)' : 'var(--ok)'}">${balance.toFixed(2).replace('.',',')} €</div>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom: 24px;">
          ${live.fridgeItems.length === 0 ? `
            <div style="grid-column: 1 / -1; text-align:center; padding:32px 20px;" class="card">
              <div class="text-small" style="margin-bottom:16px;">Kühlschrank ist leer</div>
            </div>
          ` : live.fridgeItems.map(d => `
            <div class="card" style="align-items:center; padding:16px;">
              ${d.stock <= d.min ? '<div class="pill danger" style="position:absolute; top:-10px; right:-10px;">LEER!</div>' : ''}
              <div style="width:70px; height:100px; background:var(--surface-elevated); border-radius:12px; position:relative; overflow:hidden; margin-bottom:14px; display:flex; align-items:flex-end; justify-content:center;">
                <div style="width:100%; background:var(--accent-glow); position:absolute; bottom:0; height:${(d.stock/20)*100}%; transition:height 0.4s;"></div>
                <div class="text-number" style="position:relative; z-index:1; font-size:28px; margin-bottom:10px;">${d.stock}</div>
              </div>
              <div style="font-weight:700; font-size:15px;">${d.name}</div>
              <div class="text-small mb-4">${d.price.toFixed(2)} €</div>
              <div class="flex gap-2 w-full">
                <button onclick="buyDrink('${d.id}', ${d.price}, -1)" class="btn btn-secondary" style="padding:0; font-size:24px;">-</button>
                <button onclick="buyDrink('${d.id}', ${d.price}, 1)" class="btn" style="background:var(--accent-glow); color:var(--accent); padding:0; font-size:24px;">+</button>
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
        ${live.spots.length === 0 ? `
          <div class="card" style="align-items:center; padding:32px 20px;">
            <div class="text-small">Noch keine Treffpunkte gespeichert</div>
          </div>
        ` : live.spots.filter(s => spotsFilter==='Alle' || s.cat === spotsFilter).map(s => `
          <div class="card spot-card" style="position:relative;">
            ${isAdmin() ? `<div style="position:absolute; top:12px; right:12px; display:flex; gap:6px;">
               <button onclick="openSpotForm('${s.id}')" style="background:var(--surface-elevated);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:6px;"><svg width="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>
               <button onclick="deleteSpot('${s.id}')" style="background:var(--surface-elevated);border:1px solid var(--border);color:var(--danger);border-radius:8px;padding:6px;"><svg width="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
            </div>` : ''}
            <div class="spot-header" style="${isAdmin()?'padding-right:70px;':''}">
              <h3 class="card-title" style="text-transform: none; letter-spacing: normal;">${s.name}</h3><span class="pill">${s.cat}</span>
            </div>
            <div class="spot-address">📍 ${s.address}</div>
            ${s.note ? `<div class="spot-note">"${s.note}"</div>` : ''}
            <div class="spot-actions">
              <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.address || s.name)}" target="_blank" class="spot-btn btn-spot-navi">Navi</a>
              <button onclick="shareSpot('${s.id}')" class="spot-btn btn-spot-share">Treffpunkt</button>
            </div>
          </div>
        `).join('')}
        ${isAdmin() ? `<button class="btn btn-secondary w-full" style="border-style:dashed; margin-top:16px;" onclick="openSpotForm()">+ Neuer Spot</button>` : ''}
      </div>
    ` : `
      <div>
        <div class="section-title">CREW PLAYLISTS</div>
        ${live.playlists.length === 0 ? `
          <div class="card" style="align-items:center; padding:32px 20px; margin-bottom:16px;">
            <div class="text-small">Keine Playlists hinterlegt</div>
          </div>
        ` : live.playlists.map(p => `
          <a href="${p.url}" target="_blank" class="card" style="flex-direction:row; align-items:center; padding:18px; text-decoration:none;">
            <div style="width:52px;height:52px;background:rgba(29, 185, 84, 0.1);color:#1DB954;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:24px;">🎵</div>
            <div style="flex:1; margin-left:16px;">
              <div class="card-title" style="color:var(--text);">${p.name}</div>
              <div class="text-small" style="color:#1DB954; font-weight:600;">Spotify</div>
            </div>
          </a>
        `).join('')}
        <div class="section-title">TRACK WUNSCHLISTE</div>
        ${live.songRequests.length === 0 ? `
          <div class="card" style="align-items:center; padding:32px 20px; margin-bottom:16px;">
            <div class="text-small">Keine Songwünsche</div>
          </div>
        ` : live.songRequests.map(t => `
          <div class="card card-row" style="padding:16px;">
            <div class="text-body" style="font-weight:600;">${t.name}</div>
            <button onclick="voteSong('${t.id}')" class="btn btn-secondary" style="flex:none; padding:8px 16px; min-height:0; color:var(--accent);">▲ ${t.voterUids?t.voterUids.length:0}</button>
          </div>
        `).join('')}
      </div>
    `}
  `;
}

function renderCrew() {
  const adminBlock = isAdmin() ? `
    <div id="admin-center-card" class="section-title" style="color:var(--warn); margin-top:24px;">🛡️ ADMIN-ZENTRALE</div>
    <div class="card" style="padding:16px; border:1px solid var(--warn);">
      <h3 style="font-size:14px; margin-bottom:12px; color:var(--warn);">⏳ Ausstehende Freischaltungen</h3>
      ${live.users.filter(u => u.role === 'pending').map(u => `
        <div style="background:var(--surface-elevated); padding:12px; border-radius:12px; margin-bottom:8px;">
          <div style="font-weight:bold; margin-bottom:4px;">${u.name} <span style="font-weight:normal; color:var(--text-muted); font-size:12px;">(${u.email})</span></div>
          <div style="display:flex; gap:8px;">
            <button onclick="setRole('${u.id}', 'member')" class="btn btn-primary" style="font-size:12px; padding:6px; flex:1;">Als Member</button>
            <button onclick="setRole('${u.id}', 'admin')" class="btn btn-secondary" style="font-size:12px; padding:6px; flex:1;">Als Admin</button>
            <button onclick="setRole('${u.id}', 'rejected')" class="btn btn-secondary" style="font-size:12px; padding:6px; color:var(--danger);">Ablehnen</button>
          </div>
        </div>
      `).join('')}
      ${live.users.filter(u => u.role === 'pending').length === 0 ? '<div class="text-small">Keine neuen Anfragen</div>' : ''}

      <h3 style="font-size:14px; margin-top:24px; margin-bottom:12px; color:var(--warn);">⚙️ Globales Modul</h3>
      <div class="flex justify-between items-center" style="background:var(--surface-elevated); padding:12px; border-radius:12px; margin-bottom:24px;">
        <span class="text-body" style="font-weight:600;">Kühlschrank & Kasse aktivieren</span>
        <label style="position:relative; display:inline-block; width:54px; height:30px;">
          <input type="checkbox" onchange="toggleShedModule(this.checked)" ${live.adminSettings.shedModuleEnabled ? 'checked' : ''} style="opacity:0; width:0; height:0;">
          <span style="position:absolute; cursor:pointer; top:0; left:0; right:0; bottom:0; background-color:${live.adminSettings.shedModuleEnabled?'var(--ok)':'var(--border)'}; transition:.3s; border-radius:30px;">
            <span style="position:absolute; height:24px; width:24px; left:3px; bottom:3px; background-color:white; transition:.3s; border-radius:50%; transform:translateX(${live.adminSettings.shedModuleEnabled?'24px':'0'}); box-shadow:0 2px 4px rgba(0,0,0,0.2);"></span>
          </span>
        </label>
      </div>

      <h3 style="font-size:14px; margin-bottom:12px; color:var(--warn);">👥 Aktive Accounts</h3>
      ${live.users.filter(u => u.role === 'member' || u.role === 'admin').map(u => `
        <div style="background:var(--surface-elevated); padding:12px; border-radius:12px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center;">
          <div data-action="view-profile" data-payload="${u.id}" style="cursor:pointer; flex:1; display:flex; align-items:center; justify-content:space-between; padding-right:12px;">
            <div style="font-weight:bold;">${u.name} <span class="pill ${u.role==='admin'?'warn':'ok'}">${u.role}</span></div>
            <div style="color:var(--text-muted); font-size:16px;">›</div>
          </div>
          ${u.id !== live.currentUser.id ? `
            <div style="display:flex; gap:6px;">
              ${u.role === 'member' ? `<button onclick="setRole('${u.id}', 'admin')" class="btn btn-secondary" style="font-size:11px; padding:4px;">Befördern</button>` : `<button onclick="setRole('${u.id}', 'member')" class="btn btn-secondary" style="font-size:11px; padding:4px;">Herabstufen</button>`}
              <button onclick="setRole('${u.id}', 'rejected')" class="btn btn-secondary" style="font-size:11px; padding:4px; color:var(--danger);">Sperren</button>
            </div>
          ` : '<div class="text-small">(Du)</div>'}
        </div>
      `).join('')}

      <h3 style="font-size:14px; margin-top:24px; margin-bottom:12px; color:var(--warn);">📣 Live-Push an Crew senden</h3>
      <div style="background:var(--surface-elevated); padding:12px; border-radius:12px; margin-bottom:8px;">
          <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom: 12px;">
              <button class="chip" onclick="document.getElementById('admin-push-title').value='Schuppen ist OFFEN!'; document.getElementById('admin-push-body').value='Tor ist auf – kommt rum!';">🟢 Schuppen offen</button>
              <button class="chip" onclick="document.getElementById('admin-push-title').value='Wir sind am Schrauben!'; document.getElementById('admin-push-body').value='Werkstatt läuft, schaut gerne vorbei.';">🔧 Am Schrauben</button>
              <button class="chip" onclick="document.getElementById('admin-push-title').value='Crew-Check'; document.getElementById('admin-push-body').value='Wer hat heute Bock auf Treffen?';">🍻 Treffen?</button>
          </div>
          <input type="text" id="admin-push-title" placeholder="Titel (z. B. Schuppen ist offen!)" style="margin-bottom:8px;">
          <textarea id="admin-push-body" placeholder="Nachricht an alle Handys..." style="width:100%; min-height:80px; padding:12px; background:var(--surface); border:1px solid var(--border); border-radius:12px; color:var(--text); margin-bottom: 12px; font-family: inherit;"></textarea>
          <button id="admin-push-send-btn" class="btn btn-primary w-full" style="background:var(--accent-glow); color:var(--accent);" onclick="window.sendAdminPush()">📣 Push an gesamte Crew senden</button>
      </div>
    </div>
  ` : '';

  const links = { ...DEFAULT_GROUP_LINKS, ...(live.adminSettings?.groupLinks || {}) };

  return `
    <header class="flex justify-between items-center mb-6"><h1 class="header-title">CREW & SYSTEM</h1></header>

    <div class="section-title">👥 CREW-MITGLIEDER</div>
    <div class="card" style="padding:16px;">
      ${live.users.filter(u => u.role === 'member' || u.role === 'admin').map(u => {
        const isMe = u.id === live.currentUser.id;
        const pColor = u.presenceStatus === 'here' ? 'var(--ok)' : u.presenceStatus === 'omw' ? 'var(--warn)' : 'transparent';
        const miniAv = u.avatarDataUrl || u.avatar
          ? `<img src="${u.avatarDataUrl || u.avatar}" style="width:100%;height:100%;object-fit:cover;">`
          : u.name.substring(0,2).toUpperCase();
        return `
        <div data-action="view-profile" data-payload="${u.id}" style="background:var(--surface-elevated); padding:10px 12px; border-radius:12px; margin-bottom:8px; display:flex; align-items:center; cursor:pointer;">
          <div style="width:36px; height:36px; border-radius:50%; background:${u.avatarColor || 'var(--accent)'}; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:14px; margin-right:12px; position:relative; overflow:hidden;">
            ${miniAv}
            ${pColor !== 'transparent' ? `<div style="position:absolute; bottom:0; right:0; width:10px; height:10px; background:${pColor}; border-radius:50%; border:2px solid var(--surface-elevated);"></div>` : ''}
          </div>
          <div style="flex:1;">
            <div style="font-weight:700; font-size:15px; color:var(--text); display:flex; align-items:center; gap:6px;">
              ${u.name} ${isMe ? '<span class="text-small" style="color:var(--accent); font-weight:normal;">(Du)</span>' : ''}
            </div>
            <div class="text-small" style="font-size:12px;">${u.crewTitle || 'Crew-Mitglied'}</div>
          </div>
          <div style="color:var(--text-muted); font-size:18px;">›</div>
        </div>
        `;
      }).join('')}
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <div class="section-title" style="margin:0;">UNSERE GRUPPEN</div>
      ${isAdmin() ? `<button onclick="editLinks()" class="text-accent text-small font-bold" style="padding:4px;">Bearbeiten</button>` : ''}
    </div>
    <div class="groups-grid">
      <a href="${links.whatsapp}" target="_blank" class="group-tile whatsapp-tile"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg><span>WhatsApp</span></a>
      <a href="${links.instagram}" target="_blank" class="group-tile instagram-tile"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg><span>Instagram</span></a>
      <a href="${links.snapchat}" target="_blank" class="group-tile snapchat-tile"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2"/><path d="M21 8.5A2.5 2.5 0 0 0 18.5 6H5.5A2.5 2.5 0 0 0 3 8.5v7.76"/></svg><span>Snapchat</span></a>
    </div>

    <div class="section-title">KOFFERRAUM-HELFER</div>
    <div class="card" style="padding:20px;">
      <button onclick="window.AndroidBridge?window.AndroidBridge.shareText('🚨 Liegengeblieben! Brauche kurz Hilfe/Werkzeug aus dem Kofferraum-Helfer!'):window.open('https://wa.me/?text='+encodeURIComponent('🚨 Liegengeblieben! Brauche kurz Hilfe/Werkzeug aus dem Kofferraum-Helfer!'),'_blank')" class="btn" style="background:rgba(239, 68, 68, 0.1); color:var(--danger); border:1px solid rgba(239, 68, 68, 0.3); margin-bottom:16px; height:50px;">🚨 Pannen-Hilferuf an WhatsApp</button>
      <div style="display:flex; flex-direction:column; gap:10px;">
        ${live.trunkGear.length === 0 ? `<div style="text-align:center; padding:10px;"><div class="text-small">Noch kein Werkzeug eingetragen</div></div>`
          : live.trunkGear.map(h => `<div style="display:flex; justify-content:space-between; align-items:center; background:var(--surface-elevated); padding:12px 16px; border-radius:12px; position:relative;">
            <div><div class="text-body" style="font-weight:600;">${h.item}</div><div class="text-small">bei ${h.owner}</div></div>
            ${isAdmin() ? `<div style="display:flex; gap:6px;">
               <button onclick="openTrunkForm('${h.id}')" style="background:transparent;border:none;color:var(--text);padding:6px;"><svg width="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>
               <button onclick="deleteTrunk('${h.id}')" style="background:transparent;border:none;color:var(--danger);padding:6px;"><svg width="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
            </div>` : ''}
          </div>`).join('')}
      </div>
      ${isAdmin() ? `<button class="btn btn-secondary w-full" style="border-style:dashed; margin-top:16px;" onclick="openTrunkForm()">+ Ausrüstung hinzufügen</button>` : ''}
    </div>

    <div class="section-title">ZITATE & LEGENDEN</div>
    <div style="display:flex; flex-direction:column;">
        ${live.quotes.length === 0 ? `<div class="card" style="align-items:center; padding:32px 20px;"><div class="text-small">Noch keine Zitate vorhanden</div></div>`
          : live.quotes.map(q => `
          <div class="card" style="border-left: 4px solid var(--accent); padding:20px; position:relative;">
            ${isAdmin() ? `<div style="position:absolute; top:12px; right:12px; display:flex; gap:6px;">
               <button onclick="openQuoteForm('${q.id}')" style="background:transparent;border:none;color:var(--text);padding:6px;"><svg width="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>
               <button onclick="deleteQuote('${q.id}')" style="background:transparent;border:none;color:var(--danger);padding:6px;"><svg width="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
            </div>` : ''}
            <div class="text-body" style="font-style:italic; margin-bottom:10px; ${isAdmin()?'padding-right:50px;':''} ">"${q.text}"</div>
            <div class="flex justify-between items-center"><div class="text-small">- ${q.author}, ${q.date||''}</div></div>
          </div>`).join('')}
        ${isAdmin() ? `<button class="btn btn-secondary w-full" style="border-style:dashed; margin-top:16px;" onclick="openQuoteForm()">+ Neues Zitat</button>` : ''}
    </div>

    ${adminBlock}

    <div class="section-title">SYSTEM</div>
    <div id="sys-settings" class="card" style="padding:0; overflow:hidden;">
      <div class="flex justify-between items-center" style="padding:18px 20px; border-bottom: 1px solid var(--border);">
        <span class="text-body" style="font-weight:600;">🔔 Push-Benachrichtigungen</span>
        <div style="display:flex; align-items:center; gap: 8px;">
           ${isPushActiveOnThisDevice() ? `
             <span class="pill ok">Aktiv</span>
           ` : `
             <div style="display:flex; flex-direction:column; align-items:flex-end;">
                 <button class="btn btn-secondary" style="font-size:12px; padding:6px 10px; margin-bottom:4px;" onclick="window.enablePushNotifications()">Aktivieren</button>
                 <div style="font-size: 11px; color: var(--text-muted); word-break: break-word; text-align:right; max-width: 140px;">Perm: ${'Notification' in window ? Notification.permission : 'n/a'} | ${lastPushDebug || 'Noch kein Token'}</div>
             </div>
           `}
        </div>
      </div>
      <div class="flex justify-between items-center" style="padding:18px 20px; border-bottom: 1px solid var(--border);">
        <span class="text-body" style="font-weight:600;">Design-Modus</span>
        <select onchange="localState.theme = this.value; saveLocalState(); applyTheme();" style="width:auto; min-height:36px; padding:6px 32px 6px 12px; background:var(--surface-elevated); border:none; text-align:right;">
          <option value="system" ${localState.theme==='system'?'selected':''}>System</option>
          <option value="dark" ${localState.theme==='dark'?'selected':''}>Nachtschicht</option>
          <option value="light" ${localState.theme==='light'?'selected':''}>Tageslicht</option>
        </select>
      </div>
      <div class="flex justify-between items-center" style="padding:18px 20px; border-bottom: 1px solid var(--border);">
        <span class="text-body" style="font-weight:600;">Haptik (Vibration)</span>
        <label style="position:relative; display:inline-block; width:54px; height:30px;">
          <input type="checkbox" onchange="localState.hapticsEnabled = this.checked; saveLocalState(); vibrate(10);" ${localState.hapticsEnabled ? 'checked' : ''} style="opacity:0; width:0; height:0;">
          <span style="position:absolute; cursor:pointer; top:0; left:0; right:0; bottom:0; background-color:${localState.hapticsEnabled?'var(--accent)':'var(--border)'}; transition:.3s; border-radius:30px;">
            <span style="position:absolute; height:24px; width:24px; left:3px; bottom:3px; background-color:white; transition:.3s; border-radius:50%; transform:translateX(${localState.hapticsEnabled?'24px':'0'}); box-shadow:0 2px 4px rgba(0,0,0,0.2);"></span>
          </span>
        </label>
      </div>
      <div class="flex justify-between items-center" style="padding:18px 20px; color:var(--danger); font-weight:600; cursor:pointer;" onclick="logoutFirebase()">
        Abmelden (Firebase)
      </div>
    </div>
    <div style="text-align:center; margin-top:32px; margin-bottom:12px;">
      <span style="background:var(--accent-glow); color:var(--accent); font-weight:700; font-size:13px; padding:6px 14px; border-radius:14px;">Build v5.3.2 – Spontan-Umfragen Fix</span>
    </div>`;
}

window.openUserProfileModal = function(uid) {
  vibrate(10);
  let u = live.users.find(x => x.id === uid);
  if (!u && uid === live.currentUser?.id) u = live.currentUser;
  if (!u) { showToast('Nutzer nicht gefunden', 'error'); return; }

  const isMe = live.currentUser?.id === uid;
  const avatarHtml = u.avatarDataUrl || u.avatar
    ? `<img src="${u.avatarDataUrl || u.avatar}" style="width:100%;height:100%;object-fit:cover;">`
    : u.name.substring(0,2).toUpperCase();

  let pBadge = '⚫ Nicht da';
  let pColor = 'var(--text-muted)';
  if (u.presenceStatus === 'here') { pBadge = '🟢 Im Schuppen'; pColor = 'var(--ok)'; }
  else if (u.presenceStatus === 'omw') { pBadge = '🟡 Auf dem Weg'; pColor = 'var(--warn)'; }

  const roleBadge = u.role === 'admin'
    ? `<span class="pill warn" style="font-size:10px; padding:2px 6px;">Admin</span>`
    : `<span class="pill muted" style="font-size:10px; padding:2px 6px;">Crew</span>`;

  const userCars = live.vehicles.filter(v => v.ownerUid === u.id);
  const carsHtml = userCars.length > 0
    ? userCars.map(c => `<div style="background:var(--surface); padding:8px; border-radius:8px; margin-top:6px; border:1px solid var(--border); font-size:13px;"><span style="font-weight:600;">${c.name}</span> <span class="pill ${c.status==='Läuft'?'ok':c.status==='Baustelle'?'danger':'warn'}" style="font-size:10px; padding:2px 6px; float:right;">${c.status}</span></div>`).join('')
    : `<div class="text-body">${u.carLabel || 'Noch kein Fahrzeug eingetragen'}</div>`;

  openSheet(`
    <div style="display:flex; flex-direction:column; align-items:center; margin-bottom:24px;">
      <div style="width:88px; height:88px; border-radius:50%; background:${u.avatarColor || 'var(--accent)'}; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:28px; box-shadow:0 4px 16px var(--accent-glow); position:relative; overflow:hidden; border: 3px solid ${pColor};">
        ${avatarHtml}
      </div>
      <div style="margin-top:12px; font-size:13px; font-weight:600; color:${pColor}; background:var(--surface-elevated); padding:4px 12px; border-radius:12px; border:1px solid ${pColor};">${pBadge}</div>
    </div>

    <div class="card" style="padding:16px; margin-bottom:24px; text-align:left;">
      <div class="text-small" style="margin-bottom:4px; font-weight:600;">Spitzname</div>
      <div class="text-body" style="margin-bottom:16px; display:flex; align-items:center; gap:8px; font-weight:700;">
        ${u.name || 'Unbekannt'} ${roleBadge}
      </div>

      <div class="text-small" style="margin-bottom:4px; font-weight:600;">Crew-Rolle</div>
      <div class="text-body" style="margin-bottom:16px;">${u.crewTitle || 'Crew-Mitglied'}</div>

      <div class="text-small" style="margin-bottom:4px; font-weight:600;">Fahrzeug(e)</div>
      ${carsHtml}
    </div>

    <div style="display:flex; gap:12px;">
      ${isMe ? `<button class="btn btn-secondary" style="flex:1;" onclick="closeSheet(); setTimeout(() => openProfileEditor(), 300)">Profil bearbeiten</button>` : ''}
      <button class="btn btn-primary" style="flex:1;" onclick="closeSheet()">Schließen</button>
    </div>
  `);
};

// Admin CRUD functions
window.openPollForm = function() {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  openSheet(`<h2 style="margin-bottom:24px;">Neue Umfrage</h2>
    <label class="text-small" style="margin-bottom:6px; display:block;">Frage</label>
    <input type="text" id="form-poll-q" style="margin-bottom:16px;">
    <label class="text-small" style="margin-bottom:6px; display:block;">Optionen (Kommasepariert)</label>
    <input type="text" id="form-poll-opts" placeholder="Option 1, Option 2, ..." style="margin-bottom:24px;">
    <button class="btn btn-primary w-full" onclick="savePoll()">Speichern</button>`);
};
window.savePoll = async function() {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  const q = document.getElementById('form-poll-q').value.trim();
  const optsRaw = document.getElementById('form-poll-opts').value.split(',').map(s=>s.trim()).filter(s=>s);
  if(!q || optsRaw.length<2){ showToast('Bitte Frage und mind. 2 Optionen angeben', 'error'); return; }
  await fireAdd('polls', { q, opts: optsRaw, votes: {} });
  closeSheet();
};

window.openVehicleForm = function(id = null) {
  const v = id ? live.vehicles.find(x=>x.id===id) : null;
  if(!id && !isAdmin()) { showToast('Nur Admins können neue Fahrzeuge anlegen.', 'error'); return; }
  if(id && !canEditVehicle(v)) { showToast('Du hast keine Berechtigung für dieses Fahrzeug.', 'error'); return; }

  let ownerDropdown = '';
  if (isAdmin()) {
      const usersOpts = live.users
        .filter(u => u.role === 'admin' || u.role === 'member')
        .sort((a,b) => a.name.localeCompare(b.name))
        .map(u => `<option value="${u.id}" ${v && v.ownerUid === u.id ? 'selected' : ''}>${u.name}</option>`)
        .join('');
      ownerDropdown = `
        <select id="v-owner-uid" style="margin-bottom:12px;">
          <option value="">— Kein Mitglied zugewiesen —</option>
          ${usersOpts}
        </select>
      `;
  }

  openSheet(`<h2 style="margin-bottom:24px;">${v?'Auto bearbeiten':'Neues Auto'}</h2>
    <input type="text" id="v-name" placeholder="Marke/Modell" value="${v?v.name:''}" style="margin-bottom:12px;">
    <input type="text" id="v-plate" placeholder="Kennzeichen" value="${v?v.plate||'':''}" style="margin-bottom:12px;">
    ${ownerDropdown}
    <input type="text" id="v-owner" placeholder="Besitzer (Freitext)" value="${v?v.owner:''}" style="margin-bottom:12px;">
    <div style="display:flex; gap:10px; margin-bottom:12px;">
      <input type="number" id="v-year" placeholder="Baujahr" value="${v?v.year:''}" style="flex:1;">
      <input type="number" id="v-ps" placeholder="PS" value="${v?v.ps:''}" style="flex:1;">
    </div>
    <div style="display:flex; gap:10px; margin-bottom:12px;">
      <input type="number" id="v-km" placeholder="Kilometer" value="${v?v.mileage:''}" style="flex:1;">
      <input type="text" id="v-tuev" placeholder="TÜV (MM/JJJJ)" value="${v?v.tuev||'':''}" style="flex:1;">
    </div>
    <select id="v-stat" style="margin-bottom:24px;">
      <option value="Läuft" ${v&&v.status==='Läuft'?'selected':''}>Läuft</option>
      <option value="Werkstatt" ${v&&v.status==='Werkstatt'?'selected':''}>Werkstatt</option>
      <option value="Baustelle" ${v&&v.status==='Baustelle'?'selected':''}>Baustelle</option>
    </select>
    <button class="btn btn-primary w-full" onclick="saveVehicle('${id||''}')">Speichern</button>`);
};
window.saveVehicle = async function(id) {
  const v = id ? live.vehicles.find(x=>x.id===id) : null;
  if(!id && !isAdmin()) { showToast('Nur Admins können neue Fahrzeuge anlegen.', 'error'); return; }
  if(id && !canEditVehicle(v)) { showToast('Du hast keine Berechtigung für dieses Fahrzeug.', 'error'); return; }

  const data = {
    name: document.getElementById('v-name').value.trim(),
    plate: document.getElementById('v-plate').value.trim(),
    owner: document.getElementById('v-owner').value.trim(),
    year: parseInt(document.getElementById('v-year').value)||0,
    ps: parseInt(document.getElementById('v-ps').value)||0,
    mileage: parseInt(document.getElementById('v-km').value)||0,
    tuev: document.getElementById('v-tuev').value.trim(),
    status: document.getElementById('v-stat').value
  };

  if (isAdmin()) {
      const ownerUidEl = document.getElementById('v-owner-uid');
      if (ownerUidEl) {
          data.ownerUid = ownerUidEl.value;
      }
  }

  if(!data.name || !data.owner) { showToast('Pflichtfelder: Name, Besitzer', 'error'); return; }
  if(id) await fireUpdate('vehicles', id, data);
  else await fireAdd('vehicles', data);
  closeSheet();
};
window.deleteVehicle = async function(id) {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  if(confirm('Wirklich löschen?')) await fireDelete('vehicles', id);
};

window.openSpotForm = function(id = null) {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  const s = id ? live.spots.find(x=>x.id===id) : null;
  openSheet(`<h2 style="margin-bottom:24px;">${s?'Spot bearbeiten':'Neuer Spot'}</h2>
    <input type="text" id="s-name" placeholder="Name (z.B. McD, Aral)" value="${s?s.name:''}" style="margin-bottom:12px;">
    <select id="s-cat" style="margin-bottom:12px;">
      ${['Parkplatz','Waschbox','Tanke','Essen','Schrauberplatz','Geheimspot'].map(c=>`<option value="${c}" ${s&&s.cat===c?'selected':''}>${c}</option>`).join('')}
    </select>
    <div style="display:flex; gap:10px; margin-bottom:12px;">
      <input type="text" id="s-addr" placeholder="Adresse / Koordinaten" value="${s?s.address:''}" style="flex:1;">
      <button class="btn btn-secondary" onclick="getGpsForSpot()" style="padding:0 12px;" title="GPS abfragen">📍</button>
    </div>
    <input type="text" id="s-note" placeholder="Crew-Notiz (Optional)" value="${s?s.note||'':''}" style="margin-bottom:24px;">
    <button class="btn btn-primary w-full" onclick="saveSpot('${id||''}')">Speichern</button>`);
};
window.getGpsForSpot = function() {
  navigator.geolocation.getCurrentPosition(pos => {
    document.getElementById('s-addr').value = `${pos.coords.latitude}, ${pos.coords.longitude}`;
  }, err => showToast('GPS Fehler: ' + err.message, 'error'));
};
window.saveSpot = async function(id) {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  const data = {
    name: document.getElementById('s-name').value.trim(),
    cat: document.getElementById('s-cat').value,
    address: document.getElementById('s-addr').value.trim(),
    note: document.getElementById('s-note').value.trim()
  };
  if(!data.name || !data.address) { showToast('Pflichtfelder: Name, Adresse', 'error'); return; }
  if(id) await fireUpdate('spots', id, data);
  else await fireAdd('spots', data);
  closeSheet();
};
window.deleteSpot = async function(id) {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  if(confirm('Wirklich löschen?')) await fireDelete('spots', id);
};

window.openTrunkForm = function(id = null) {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  const t = id ? live.trunkGear.find(x=>x.id===id) : null;
  openSheet(`<h2 style="margin-bottom:24px;">${t?'Helfer bearbeiten':'Neuer Helfer'}</h2>
    <input type="text" id="t-item" placeholder="Gegenstand (z.B. Wagenheber)" value="${t?t.item:''}" style="margin-bottom:12px;">
    <input type="text" id="t-owner" placeholder="Besitzer / Auto" value="${t?t.owner:''}" style="margin-bottom:12px;">
    <input type="text" id="t-note" placeholder="Kurze Notiz" value="${t?t.note||'':''}" style="margin-bottom:24px;">
    <button class="btn btn-primary w-full" onclick="saveTrunk('${id||''}')">Speichern</button>`);
};
window.saveTrunk = async function(id) {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  const data = {
    item: document.getElementById('t-item').value.trim(),
    owner: document.getElementById('t-owner').value.trim(),
    note: document.getElementById('t-note').value.trim()
  };
  if(!data.item || !data.owner) { showToast('Pflichtfelder: Gegenstand, Besitzer', 'error'); return; }
  if(id) await fireUpdate('trunkGear', id, data);
  else await fireAdd('trunkGear', data);
  closeSheet();
};
window.deleteTrunk = async function(id) {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  if(confirm('Wirklich löschen?')) await fireDelete('trunkGear', id);
};

window.openQuoteForm = function(id = null) {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  const q = id ? live.quotes.find(x=>x.id===id) : null;
  openSheet(`<h2 style="margin-bottom:24px;">${q?'Zitat bearbeiten':'Neues Zitat'}</h2>
    <input type="text" id="q-text" placeholder="Spruch/Zitat" value="${q?q.text:''}" style="margin-bottom:12px;">
    <input type="text" id="q-author" placeholder="Von wem" value="${q?q.author:''}" style="margin-bottom:12px;">
    <input type="text" id="q-date" placeholder="Datum / Kontext (Optional)" value="${q?q.date||'':''}" style="margin-bottom:24px;">
    <button class="btn btn-primary w-full" onclick="saveQuote('${id||''}')">Speichern</button>`);
};
window.saveQuote = async function(id) {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  const data = {
    text: document.getElementById('q-text').value.trim(),
    author: document.getElementById('q-author').value.trim(),
    date: document.getElementById('q-date').value.trim()
  };
  if(!data.text || !data.author) { showToast('Pflichtfelder: Text, Autor', 'error'); return; }
  if(id) await fireUpdate('quotes', id, data);
  else await fireAdd('quotes', data);
  closeSheet();
};
window.deleteQuote = async function(id) {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  if(confirm('Wirklich löschen?')) await fireDelete('quotes', id);
};

// Action Helpers
window.changeSubTab = function(t, st) { vibrate(10); if(t === 'garage') subTabGarage = st; if(t === 'spots') subTabSpots = st; renderApp(''); };

window.updatePresence = async function(status) {
  vibrate(10);
  try {
    await db.collection('users').doc(live.currentUser.id).update({ presenceStatus: status, updatedAt: Date.now() });
  } catch(e) { showToast('Sync-Fehler: ' + (e.code||e.message), 'error'); }
};

window.setSchuppenStatus = async function(s) {
  if (!isAdmin()) { showToast('Nur Admins dürfen den Schuppen-Status ändern.', 'error'); return; }
  vibrate(20);
  try {
    await db.collection('config').doc('hubStatus').set({ state: s, updatedBy: live.currentUser.name, updatedByUid: live.currentUser.id, updatedAt: Date.now() }, { merge: true });
  } catch(e) { showToast('Sync-Fehler: ' + (e.code||e.message), 'error'); }
};

window.buyDrink = async function(id, price, qty) {
  vibrate(qty>0?10:20);
  try {
    const drink = live.fridgeItems.find(d => d.id === id);
    if(!drink || (qty < 0 && drink.stock <= 0)) return;
    await db.collection('fridgeItems').doc(id).update({ stock: Math.max(0, drink.stock + qty), updatedAt: Date.now() });
    if(qty < 0) {
      await fireAdd('cashEntries', { amount: -Math.abs(price), type: 'drink', itemName: drink.name });
    }
  } catch(e) { showToast('Sync-Fehler: ' + (e.code||e.message), 'error'); }
};

window.votePoll = async function(pollId, optIdx) {
  if (!live.currentUser || Number.isNaN(optIdx)) return;
  vibrate(10);
  try {
    const uid = auth?.currentUser?.uid || live.currentUser?.id || live.currentUser?.uid;
    if (!uid) throw new Error('Nicht angemeldet');
    const poll = live.polls.find(p => p.id === pollId);
    const currentVote = (poll && poll.votes) ? poll.votes[uid] : undefined;

    const pollRef = db.collection('polls').doc(pollId);
    if (currentVote !== undefined && Number(currentVote) === optIdx) {
      await pollRef.update({
        [`votes.${uid}`]: firebase.firestore.FieldValue.delete(),
        updatedAt: Date.now()
      });
      showToast('Stimme zurückgezogen', 'ok');
    } else {
      await pollRef.update({
        [`votes.${uid}`]: optIdx,
        updatedAt: Date.now()
      });
      showToast('Stimme gezählt!', 'ok');
    }
  } catch(err) {
    showToast('Abstimm-Fehler: ' + (err.code || err.message), 'error');
  }
};

window.voteSong = async function(songId) {
  vibrate(10);
  try {
    const s = live.songRequests.find(x=>x.id===songId);
    let uids = s.voterUids || [];
    if(uids.includes(live.currentUser.id)) uids = uids.filter(u=>u!==live.currentUser.id);
    else uids.push(live.currentUser.id);
    await db.collection('songRequests').doc(songId).update({ voterUids: uids, updatedAt: Date.now() });
  } catch(e) { showToast('Sync-Fehler: ' + (e.code||e.message), 'error'); }
};

window.setRole = async function(uid, role) {
  try {
    await db.collection('users').doc(uid).update({ role: role, updatedAt: Date.now() });
    showToast('Rolle aktualisiert!', 'ok');
  } catch(e) { showToast('Sync-Fehler: ' + (e.code||e.message), 'error'); }
};

window.toggleShedModule = async function(enabled) {
  try {
    await db.collection('config').doc('adminSettings').set({ shedModuleEnabled: enabled, updatedAt: Date.now() }, { merge: true });
  } catch(e) { showToast('Sync-Fehler: ' + (e.code||e.message), 'error'); }
};

function isApproved() {
    return live.currentUser && (live.currentUser.role === 'admin' || live.currentUser.role === 'member');
}

async function saveFcmTokenToFirestore(token) {
    if (!token || !auth?.currentUser || !isApproved()) return;
    const existingTokens = Array.isArray(live.currentUser?.fcmTokens) ? live.currentUser.fcmTokens : [];
    if (syncedFcmToken === token || existingTokens.includes(token)) {
        syncedFcmToken = token;
        return;
    }
    syncedFcmToken = token;

    try {
        await db.collection('users').doc(auth.currentUser.uid).update({
            fcmTokens: firebase.firestore.FieldValue.arrayUnion(token),
            updatedAt: Date.now()
        });
    } catch(e) { console.error("Error saving FCM token", e); }
}

window.onNativeFcmToken = (token) => saveFcmTokenToFirestore(token);

window.enablePushNotifications = async function() {
    if (!isApproved()) return;

    try {
        if (window.AndroidBridge && window.AndroidBridge.getFcmToken) {
            const t = window.AndroidBridge.getFcmToken();
            if (t) {
                await saveFcmTokenToFirestore(t);
                showToast("Android-Push ist aktiv!", "ok");
                document.getElementById('push-prompt-banner')?.remove();
                scheduleRender();
                return;
            }
        }

        const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent);
        const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

        if (isIos && !isStandalone) {
            lastPushDebug = 'Browser statt PWA (iOS)';
            showToast("Auf dem iPhone erst über Teilen -> Zum Home-Bildschirm hinzufügen und von dort öffnen!", "warn");
            scheduleRender();
            return;
        }

        if (!('Notification' in window) || !('serviceWorker' in navigator)) {
            lastPushDebug = 'Kein Notification/SW Support';
            showToast("Push wird von diesem Browser nicht unterstützt.", "error");
            scheduleRender();
            return;
        }

        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
             lastPushDebug = 'Berechtigung: ' + perm;
             showToast("Push-Berechtigung wurde abgelehnt. Bitte in den iPhone-Einstellungen aktivieren.", "error");
             scheduleRender();
             return;
        }

        let reg = await navigator.serviceWorker.getRegistration('./');
        if (!reg) reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
        if (!reg.active) {
            reg = await Promise.race([
                navigator.serviceWorker.ready,
                new Promise((_, rej) => setTimeout(() => rej(new Error('Service Worker Timeout (bitte App 1x neu starten)')), 6000))
            ]);
        }

        if (typeof firebase.messaging !== 'function') throw new Error('firebase-messaging-compat.js nicht geladen');

        const messaging = firebase.messaging();
        let token = '';
        try {
            token = await messaging.getToken({ vapidKey: VAPID_PUBLIC_KEY, serviceWorkerRegistration: reg });
        } catch (firstErr) {
            try {
                const oldSub = await reg.pushManager.getSubscription();
                if (oldSub) await oldSub.unsubscribe();
                token = await messaging.getToken({ vapidKey: VAPID_PUBLIC_KEY, serviceWorkerRegistration: reg });
            } catch (secondErr) {
                throw secondErr;
            }
        }

        if (!token) {
            throw new Error("Kein Push-Token von Apple/Firebase erhalten");
        }

        localStorage.setItem('schuppen_web_fcm_token', token);
        await saveFcmTokenToFirestore(token);

        lastPushDebug = 'OK (Token gespeichert: ' + token.slice(0, 10) + '...)';

        document.getElementById('push-prompt-banner')?.remove();
        showToast("🔔 iPhone-Push erfolgreich aktiviert!", "ok");
        scheduleRender();

        messaging.onMessage(payload => {
            const n = payload.notification || {};
            showToast((n.title ? n.title + ': ' : '') + (n.body || 'Neue Nachricht'), 'ok');
        });

    } catch(err) {
        lastPushDebug = 'Fehler: ' + (err.code || '') + ' ' + (err.message || String(err));
        showToast("Fehler bei Push-Aktivierung: " + err.message, "error");
        scheduleRender();
    }
}

// Auto-Repair beim Start für PWA
document.addEventListener('DOMContentLoaded', async () => {
    if (!window.AndroidBridge && 'serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js', { scope: './' });
    }
});

window.sendAdminPush = async function() {
    if (!isAdmin()) return;

    const title = document.getElementById('admin-push-title').value.trim();
    const body = document.getElementById('admin-push-body').value.trim();
    const btn = document.getElementById('admin-push-send-btn');

    if (!title || !body) {
        showToast("Bitte Titel und Nachricht eingeben.", "error");
        return;
    }

    btn.disabled = true;
    btn.innerText = "Wird gesendet...";

    try {
        const idToken = await auth.currentUser.getIdToken();
        const res = await fetch(PUSH_WORKER_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + idToken
            },
            body: JSON.stringify({ title, body })
        });

        const data = await res.json();

        if (res.ok) {
            document.getElementById('admin-push-title').value = '';
            document.getElementById('admin-push-body').value = '';
            showToast(`Push gesendet! (${data.sent || 0} Gerät(e) erreicht)`, "ok");
        } else {
            showToast("Fehler: " + (data.error || "Unbekannt"), "error");
        }
    } catch(err) {
        showToast("Fehler beim Senden: " + err.message, "error");
    } finally {
        btn.disabled = false;
        btn.innerText = "📣 Push an gesamte Crew senden";
    }
}

// Bottom Nav
document.body.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const a = btn.dataset.action, p = btn.dataset.payload;
  if (a === 'nav') {
    if(p === currentTab) return;
    vibrate(10);
    const i1 = tabs.indexOf(currentTab), i2 = tabs.indexOf(p);
    currentTab = p; renderApp(i1 < i2 ? 'fade-slide-left' : 'fade-slide-right');
  } else if (a === 'view-profile') {
    openUserProfileModal(p);
  } else if (a === 'vote-poll') {
    vibrate(10);
    const pollId = btn.dataset.pollId;
    const optIdx = Number(btn.dataset.optionIdx);
    if (pollId && !Number.isNaN(optIdx)) {
      votePoll(pollId, optIdx);
    }
  } else if (a === 'del-poll') {
    vibrate(10);
    const pollObj = live.polls.find(x => x.id === p);
    if (!isAdmin() && pollObj?.createdByUid !== live.currentUser?.id) {
      showToast('Nur Admins oder der Ersteller dürfen die Umfrage löschen.', 'error');
      return;
    }
    db.collection('polls').doc(p).delete()
      .then(() => showToast('Umfrage gelöscht.', 'ok'))
      .catch(err => showToast('Lösch-Fehler: ' + (err.code || err.message), 'error'));
  } else if (a === 'open-timer') {
    openSheet(`<h2 style="text-align:center; margin-bottom:24px;">SPRINT TIMER</h2><div class="segmented"><button class="active">0-50</button><button>0-100</button></div><div style="text-align:center; font-family:var(--font-display); font-size:90px; font-weight:bold; color:var(--accent); margin:20px 0;">0<span style="font-size:24px; color:var(--text);">km/h</span></div><div style="text-align:center; color:var(--text-muted); font-size:15px; margin-bottom:32px;">GPS Suche...</div><button class="btn btn-primary w-full" onclick="closeSheet()">Zurück</button>`);
  } else if (a === 'open-fuel') {
    openSheet(`<h2 style="text-align:center; margin-bottom:24px;">SPRIT-TEILER</h2>
      <div style="display:flex; gap:12px; margin-bottom:16px;"><div style="flex:1;"><label class="text-small">Strecke (km)</label><input type="number" id="fuel-km" value="150" oninput="calcFuel()"></div><div style="flex:1;"><label class="text-small">L/100km</label><input type="number" id="fuel-cons" value="8.5" oninput="calcFuel()"></div></div>
      <div style="display:flex; gap:12px; margin-bottom:30px;"><div style="flex:1;"><label class="text-small">Preis (€/L)</label><input type="number" id="fuel-p" value="1.85" step="0.01" oninput="calcFuel()"></div><div style="flex:1;"><label class="text-small">Personen</label><input type="number" id="fuel-pers" value="3" min="1" max="5" oninput="calcFuel()"></div></div>
      <div class="card" style="flex-direction:row; justify-content:space-between; align-items:center; background:var(--surface-elevated); margin-bottom:24px; padding:20px;"><div><div class="text-small">Gesamtkosten</div><div id="fuel-total" class="text-number" style="font-size:24px;">23.59 €</div></div><div style="text-align:right;"><div class="text-small" style="color:var(--accent); font-weight:700;">Anteil pro Kopf</div><div id="fuel-head" class="text-number" style="font-size:32px; color:var(--accent);">7.86 €</div></div></div>
      <button class="btn btn-whatsapp w-full" onclick="shareFuel()">Abrechnung senden</button>`);
    calcFuel();
  } else if (a === 'open-wa-composer') {
    openSheet(`<h2 style="margin-bottom:24px;">WhatsApp Post</h2>
      <div class="text-small" style="margin-bottom:10px; font-weight:600;">AKTUELLER STATUS</div>
      <div class="segmented"><button id="wa-s-open" onclick="window.waSetS('open')" class="${live.hubStatus.state==='open'?'active':''}" style="color:var(--ok);">OFFEN</button><button id="wa-s-work" onclick="window.waSetS('work')" class="${live.hubStatus.state==='work'?'active':''}" style="color:var(--warn);">SCHRAUBEN</button><button id="wa-s-close" onclick="window.waSetS('closed')" class="${live.hubStatus.state==='closed'?'active':''}" style="color:var(--danger);">ZU</button></div>
      <input type="hidden" id="wa-stat-sel" value="${live.hubStatus.state}">
      <div class="text-small" style="margin-bottom:10px; font-weight:600;">AKTION / TEXT</div><input type="text" id="wa-act-in" placeholder="Eigene Aktion eingeben (optional)..." style="margin-bottom:14px;">
      <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:30px;">${['🔧 Schrauben', '🍻 Chillen', '🏎️ Projekt', '🍕 Bestellen', 'Ab jetzt'].map(c => `<button onclick="document.getElementById('wa-act-in').value += '${c} '" class="chip">${c}</button>`).join('')}</div>
      <div class="flex gap-3"><button class="btn btn-secondary" onclick="executeWaPost(false)">Kopieren</button><button class="btn btn-whatsapp" onclick="executeWaPost(true)">WhatsApp</button></div>`);
  } else if (a === 'edit-profile') {
    openProfileEditor();
  }
});

window.openProfileEditor = function() {
  openSheet(`<h2 style="margin-bottom:24px; text-align:center;">Mein Profil</h2>
      <div style="display:flex; flex-direction:column; align-items:center; margin-bottom:24px;">
        <div style="width:88px; height:88px; border-radius:50%; background:var(--accent); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:28px; box-shadow:0 4px 16px var(--accent-glow); margin-bottom:16px; position:relative; overflow:hidden;" id="prof-av-preview">
          ${live.currentUser.avatarDataUrl ? `<img src="${live.currentUser.avatarDataUrl}" style="width:100%;height:100%;object-fit:cover;">` : live.currentUser.name.substring(0,2).toUpperCase()}
        </div>
        <div style="display:flex; gap:12px;">
          <label class="btn btn-secondary" style="font-size:13px; padding:8px 16px; cursor:pointer;">Bild wählen<input type="file" id="prof-img-upload" accept="image/*" style="display:none;" onchange="processAvatarUpload(event)"></label>
          ${live.currentUser.avatarDataUrl ? `<button class="btn btn-secondary" style="font-size:13px; padding:8px 16px; color:var(--danger);" onclick="document.getElementById('prof-av-preview').innerHTML='${live.currentUser.name.substring(0,2).toUpperCase()}'; window.tempAv = '';">Löschen</button>` : ''}
        </div>
      </div>
      <label class="text-small" style="margin-bottom:6px; display:block;">Spitzname</label><input type="text" id="prof-name" value="${live.currentUser.name}" style="margin-bottom:16px;">
      <label class="text-small" style="margin-bottom:6px; display:block;">Crew-Rolle</label><input type="text" id="prof-role" value="${live.currentUser.crewTitle||''}" style="margin-bottom:16px;">
      <label class="text-small" style="margin-bottom:6px; display:block;">Mein Auto / Status</label><input type="text" id="prof-car" value="${live.currentUser.carLabel||''}" style="margin-bottom:24px;">
      <button class="btn btn-primary w-full" onclick="saveProfile()">Profil speichern</button>`);
  window.tempAv = live.currentUser.avatarDataUrl || '';
};

window.editLinks = function() {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  const links = { ...DEFAULT_GROUP_LINKS, ...(live.adminSettings?.groupLinks || {}) };
  openSheet(`<h2 style="margin-bottom:24px;">Gruppen-Links</h2>
    <div style="display:flex; flex-direction:column; gap:16px; margin-bottom:30px;">
      <div><label class="text-small" style="margin-bottom:6px; display:block;">WhatsApp-Gruppe</label><input type="text" id="link-wa" value="${links.whatsapp}"></div>
      <div><label class="text-small" style="margin-bottom:6px; display:block;">Instagram</label><input type="text" id="link-ig" value="${links.instagram}"></div>
      <div><label class="text-small" style="margin-bottom:6px; display:block;">Snapchat</label><input type="text" id="link-sc" value="${links.snapchat}"></div>
      <div><label class="text-small" style="margin-bottom:6px; display:block;">Discord</label><input type="text" id="link-dc" value="${links.discord}"></div>
    </div>
    <div class="flex gap-3"><button class="btn btn-primary w-full" onclick="saveLinks()">Speichern</button></div>`);
};

window.saveLinks = async function() {
  if(!isAdmin()){ showToast('Aktuell nur für Admins freigeschaltet.', 'error'); return; }
  try {
    await db.collection('config').doc('adminSettings').set({
      'groupLinks.whatsapp': document.getElementById('link-wa').value.trim(),
      'groupLinks.instagram': document.getElementById('link-ig').value.trim(),
      'groupLinks.snapchat': document.getElementById('link-sc').value.trim(),
      'groupLinks.discord': document.getElementById('link-dc').value.trim(),
      updatedAt: Date.now()
    }, { merge: true });
    closeSheet();
  } catch(e) { showToast('Sync-Fehler: ' + (e.code||e.message), 'error'); }
};

window.shareSpot = function(id) {
  const s = live.spots.find(x=>x.id===id);
  if(!s) return;
  openSheet(`<h2 style="margin-bottom:24px;">Treffpunkt posten</h2>
    <div class="card" style="padding:16px; margin-bottom:24px; background:var(--surface-elevated);"><div style="font-weight:700; font-size:18px;">${s.name}</div><div class="text-small">📍 ${s.address}</div></div>
    <div class="text-small" style="margin-bottom:10px; font-weight:600;">UHRZEIT</div>
    <div class="scroll-x" style="margin-bottom:16px;">
      <button onclick="postSpotWa('${s.name}', '${s.address}', 'Ab jetzt')" class="chip">Ab jetzt</button>
      <button onclick="postSpotWa('${s.name}', '${s.address}', '20:00')" class="chip">20:00</button>
      <button onclick="postSpotWa('${s.name}', '${s.address}', 'Spontan')" class="chip">Spontan</button>
    </div>
    <input type="text" id="spot-wa-time" placeholder="Oder Freitext tippen..." style="margin-bottom:24px;">
    <button class="btn btn-whatsapp w-full" onclick="postSpotWa('${s.name}', '${s.address}', document.getElementById('spot-wa-time').value)">In WhatsApp öffnen</button>`);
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

window.waSetS = function(s) {
  document.getElementById('wa-stat-sel').value = s;
  document.getElementById('wa-s-open').className = s==='open'?'active':'';
  document.getElementById('wa-s-work').className = s==='work'?'active':'';
  document.getElementById('wa-s-close').className = s==='closed'?'active':'';
};
window.executeWaPost = function(openApp) {
  const sRaw = document.getElementById('wa-stat-sel').value;
  const stat = sRaw === 'open' ? 'OFFEN' : sRaw === 'work' ? 'AM SCHRAUBEN' : 'ZU';
  const act = document.getElementById('wa-act-in').value.trim();
  const pres = live.users.filter(u=>u.presenceStatus==='here'||u.presenceStatus==='omw').map(p => p.name).join(', ');
  let msg = `🚨 Schuppen ist ${stat}!\n`;
  if (act) msg += `Aktion: ${act}\n`;
  if (pres) msg += `Crew vor Ort: ${pres}\n`;
  if (!openApp) { navigator.clipboard.writeText(msg).then(() => showToast('Kopiert!', 'ok')); }
  else { if (window.AndroidBridge && window.AndroidBridge.shareText) window.AndroidBridge.shareText(msg); else window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank'); }
  closeSheet();
};
window.postSpotWa = function(name, address, time) {
  if(!time) return;
  const msg = `📍 Treffpunkt: ${name}\n⏰ Wann: ${time}\n🗺️ Maps: https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || name)}`;
  if (window.AndroidBridge && window.AndroidBridge.shareText) window.AndroidBridge.shareText(msg); else window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  closeSheet();
};

window.processAvatarUpload = function(e) {
  const file = e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = function(ev) {
    const img = new Image();
    img.onload = function() {
      const canvas = document.createElement('canvas');
      const size = Math.min(img.width, img.height);
      canvas.width = 160; canvas.height = 160;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, (img.width-size)/2, (img.height-size)/2, size, size, 0, 0, 160, 160);
      window.tempAv = canvas.toDataURL('image/jpeg', 0.72);
      document.getElementById('prof-av-preview').innerHTML = `<img src="${window.tempAv}" style="width:100%;height:100%;object-fit:cover;">`;
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
};
window.saveProfile = async function() {
  const n = document.getElementById('prof-name').value.trim();
  if(!n) return;
  try {
    await db.collection('users').doc(live.currentUser.id).update({
      name: n,
      crewTitle: document.getElementById('prof-role').value.trim(),
      carLabel: document.getElementById('prof-car').value.trim(),
      avatarDataUrl: window.tempAv || '',
      updatedAt: Date.now()
    });
    closeSheet();
    showToast('Profil gespeichert!', 'ok');
  } catch(e) { showToast('Sync-Fehler: ' + (e.code||e.message), 'error'); }
};

function init() {
  applyTheme();
  initFirebase();
  const s = document.getElementById('splash');
  const txt = "SCHUPPENWERKSTATT";
  const el = document.getElementById('splash-typing');
  let i = 0;

  // Startzeit merken, um Mindestdauer zu berechnen
  const startTime = Date.now();
  const MIN_SPLASH_MS = 1500;

  function typeChar() {
    if (i < txt.length) {
      el.textContent += txt.charAt(i); i++;
      // Etwas langsamer tippen für schönen Effekt (insg. ca 900-1100ms)
      setTimeout(typeChar, 50 + Math.random() * 20);
    } else {
      document.getElementById('splash-cursor').style.animation = 'none';
      document.getElementById('splash-cursor').style.opacity = '1';
      document.getElementById('splash-subtitle').classList.add('show');
      document.getElementById('splash-loader').classList.add('show');
      document.getElementById('splash-loader-fill').style.width = '100%';

      const startApp = () => {
        s.style.display = 'none';
      };

      const timeElapsed = Date.now() - startTime;
      // Nach dem Tippen kurz stehen lassen (400ms) + sicherstellen, dass mind. 1.5s vergangen sind
      const remainingWait = Math.max(400, MIN_SPLASH_MS - timeElapsed);

      setTimeout(() => {
        s.style.transition = 'opacity 0.35s ease';
        s.style.opacity = '0';
        setTimeout(startApp, 350);
      }, remainingWait);
    }
  }
  // Kurz warten vorm Loslegen
  setTimeout(typeChar, 100);
}
init();