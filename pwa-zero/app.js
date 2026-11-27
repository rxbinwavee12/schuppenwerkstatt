// ==========================================
// SCHUPPENWERKSTATT - ZERO-BUILD ENGINE (Vanilla JS)
// ==========================================

// --- 1. STATE & DATA MANAGEMENT ---
const DB_KEY = 'schuppen_db';

const defaultData = {
  theme: 'dark', // dark, light, system
  user: null,
  schuppenStatus: 'CLOSE', // OPEN, WORK, CLOSE
  activity: 'Schrauben & Spezi vernichten',
  balance: -4.50,
  todos: [
    { id: 1, text: 'Bremsenreiniger kaufen', done: false },
    { id: 2, text: 'Altöl wegbringen', done: true }
  ],
  vehicles: [
    { id: 'v1', type: 'Moped', name: 'Simson S51', mileage: 12450, status: 'Läuft' },
    { id: 'v2', type: 'Auto', name: 'Golf 4 GTI', mileage: 215000, status: 'Baustelle' }
  ],
  drinks: [
    { id: 'd1', name: 'Paulaner Spezi', stock: 8, min: 4, price: 1.5 },
    { id: 'd2', name: 'Sternburg', stock: 12, min: 6, price: 1.0 },
    { id: 'd3', name: 'Monster', stock: 2, min: 3, price: 2.0 }
  ]
};

let state = JSON.parse(localStorage.getItem(DB_KEY)) || { ...defaultData };
function saveState() { localStorage.setItem(DB_KEY, JSON.stringify(state)); }

// --- 2. THEME ENGINE ---
function applyTheme() {
  const root = document.documentElement;
  const meta = document.getElementById('theme-color-meta');
  let activeTheme = state.theme;

  if (activeTheme === 'system') {
    activeTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  root.className = activeTheme;
  meta.setAttribute('content', activeTheme === 'dark' ? '#0C0E12' : '#EEF1F5');
}

// --- 3. HARDWARE & PWA ---
function vibrate(pattern) {
  if (navigator.vibrate) navigator.vibrate(pattern);
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(console.error);
  });
}

// --- 4. AUDIO SYNTH (Soundboard) ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playSynth(type) {
  vibrate(50);
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain); gain.connect(audioCtx.destination);

  const now = audioCtx.currentTime;
  if(type === 'horn') { osc.type = 'sawtooth'; osc.frequency.setValueAtTime(400, now); }
  else if(type === 'rev') { osc.type = 'square'; osc.frequency.setValueAtTime(80, now); osc.frequency.linearRampToValueAtTime(300, now + 0.3); }
  else if(type === 'impact') { osc.type = 'triangle'; osc.frequency.setValueAtTime(100, now); }
  else if(type === 'alarm') { osc.type = 'sine'; osc.frequency.setValueAtTime(800, now); osc.frequency.linearRampToValueAtTime(400, now+0.2); }
  else if(type === 'win') { osc.type = 'sine'; osc.frequency.setValueAtTime(523.25, now); osc.frequency.setValueAtTime(659.25, now+0.1); }

  osc.start(now);
  gain.gain.setValueAtTime(1, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
  osc.stop(now + 0.5);
}

// --- 5. BOTTOM SHEET LOGIC ---
const sheetOverlay = document.getElementById('sheet-overlay');
const bottomSheet = document.getElementById('bottom-sheet');
const sheetContent = document.getElementById('sheet-content');
let startY = 0, currentY = 0;

function openSheet(html) {
  vibrate(10);
  sheetContent.innerHTML = html;
  sheetOverlay.classList.add('active');
  bottomSheet.classList.add('active');
  bottomSheet.style.transform = `translateY(0px)`;
}

function closeSheet() {
  bottomSheet.style.transform = `translateY(100%)`;
  sheetOverlay.classList.remove('active');
  setTimeout(() => { sheetContent.innerHTML = ''; }, 300);
}

sheetOverlay.addEventListener('click', closeSheet);
bottomSheet.addEventListener('touchstart', e => { startY = e.touches[0].clientY; currentY = 0; }, {passive: true});
bottomSheet.addEventListener('touchmove', e => {
  const y = e.touches[0].clientY - startY;
  if (y > 0) { currentY = y; bottomSheet.style.transform = `translateY(${y}px)`; }
}, {passive: true});
bottomSheet.addEventListener('touchend', () => {
  if (currentY > 100) closeSheet();
  else bottomSheet.style.transform = `translateY(0px)`;
});


// --- 6. UI RENDERER (Templates) ---
const contentArea = document.getElementById('content');
let currentTab = 'dashboard';

function renderApp() {
  const tabs = {
    dashboard: renderDashboard,
    garage: renderGarage,
    fridge: renderFridge,
    sound: renderSound,
    crew: renderCrew
  };
  contentArea.innerHTML = `<div class="fade-in stagger">${tabs[currentTab]()}</div>`;
  updateNavIndicator();
  saveState();
}

function updateNavIndicator() {
  const items = document.querySelectorAll('.nav-item');
  const indicator = document.getElementById('nav-indicator');
  items.forEach((item, index) => {
    if (item.dataset.payload === currentTab) {
      item.classList.add('active');
      indicator.style.transform = `translateX(${index * 100}%)`;
    } else {
      item.classList.remove('active');
    }
  });
}

// -- TABS HTML GENERATORS --
function renderDashboard() {
  const statusColor = state.schuppenStatus === 'OPEN' ? 'ok' : state.schuppenStatus === 'WORK' ? 'warn' : 'muted';
  const statusText = state.schuppenStatus === 'OPEN' ? 'SCHUPPEN OFFEN' : state.schuppenStatus === 'WORK' ? 'AM SCHRAUBEN' : 'SCHUPPEN ZU';

  return `
    <header class="flex justify-between items-center py-2 mb-4">
      <h1 style="font-size: 24px;">DASHBOARD</h1>
      <div style="width:40px;height:40px;border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:bold;">ME</div>
    </header>

    <div class="bg-surface rounded-2xl border hero-card" data-status="${state.schuppenStatus}">
      <div class="hero-pulse"></div>
      <button class="power-btn" data-action="toggle-status">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>
      </button>
      <h2 style="margin-top: 24px; font-size: 28px; color: var(--${statusColor});">${statusText}</h2>
      <input type="text" id="activity-input" value="${state.activity}" data-action="update-activity" style="background:transparent; border:none; border-bottom: 1px dashed var(--border); text-align:center; margin-top:8px; color:var(--text-muted);">

      <button data-action="share-wa" style="margin-top:24px; width:100%; background: rgba(37, 211, 102, 0.1); color: #25D366; padding: 12px; border-radius: 12px; font-weight:bold; display:flex; justify-content:center; gap:8px;">
        <svg width="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
        In WhatsApp posten
      </button>
    </div>

    <div class="bg-surface rounded-2xl border p-4 mt-4">
      <h3 style="font-size: 18px; margin-bottom: 16px;">TO-DOS & BESORGUNGEN</h3>
      <div style="display:flex; flex-direction:column; gap:12px;">
        ${state.todos.map(t => `
          <div data-action="toggle-todo" data-payload="${t.id}" class="bg-elevated p-4 rounded-xl flex items-center gap-4" style="cursor:pointer;">
            <div style="width:24px;height:24px;border-radius:50%;border:2px solid ${t.done ? 'var(--ok)' : 'var(--text-muted)'}; background:${t.done ? 'var(--ok)' : 'transparent'};"></div>
            <span style="flex:1; ${t.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${t.text}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderGarage() {
  return `
    <header class="flex justify-between items-center py-2 mb-4">
      <h1 style="font-size: 24px;">FUHRPARK</h1>
    </header>

    <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom: 24px;">
      <button data-action="open-mix-calc" class="bg-surface border rounded-2xl p-4 flex" style="flex-direction:column; gap:8px;">
        <div style="width:48px;height:48px;background:var(--accent);border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:bold;">1:50</div>
        <span style="font-weight:bold; font-size:14px;">Gemisch</span>
      </button>
      <button data-action="open-timer" class="bg-surface border rounded-2xl p-4 flex" style="flex-direction:column; gap:8px;">
        <div style="width:48px;height:48px;background:var(--surface-elevated);border-radius:50%;display:flex;align-items:center;justify-content:center;">⏱️</div>
        <span style="font-weight:bold; font-size:14px;">Sprint Timer</span>
      </button>
    </div>

    <div style="display:flex; flex-direction:column; gap:16px;">
      ${state.vehicles.map(v => `
        <div class="bg-surface border rounded-2xl p-4 flex items-center gap-4">
          <div style="width:64px;height:64px;background:var(--surface-elevated);border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:24px;">
            ${v.type === 'Moped' ? '🏍️' : '🚗'}
          </div>
          <div style="flex:1;">
            <h3 style="font-size:18px;">${v.name}</h3>
            <div class="text-muted" style="font-size:14px; margin-top:4px;">${v.mileage} km • ${v.status}</div>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderFridge() {
  return `
    <header class="flex justify-between items-center py-2 mb-4">
      <h1 style="font-size: 24px;">KÜHLSCHRANK</h1>
    </header>

    <div class="bg-surface border rounded-2xl p-6 mb-6 flex justify-between items-center" style="background: linear-gradient(135deg, var(--surface), var(--surface-elevated));">
      <div>
        <div class="text-muted" style="font-size:12px; font-weight:bold;">DEIN DECKEL</div>
        <div style="font-family:var(--font-display); font-size:40px; font-weight:bold; color: ${state.balance < 0 ? 'var(--danger)' : 'var(--ok)'}">
          ${state.balance.toFixed(2).replace('.',',')} €
        </div>
      </div>
      <button class="bg-surface border p-3 rounded-xl">💳</button>
    </div>

    <div class="fridge-grid">
      ${state.drinks.map(d => `
        <div class="bg-surface border rounded-2xl p-4 drink-card">
          ${d.stock <= d.min ? '<div class="badge">LEER!</div>' : ''}
          <div class="drink-visual">
            <div class="drink-fill" style="height: ${(d.stock/20)*100}%"></div>
            <div class="drink-count">${d.stock}</div>
          </div>
          <div style="font-weight:bold; text-align:center; font-size:14px;">${d.name}</div>
          <div class="text-muted" style="font-size:12px; margin-bottom:12px;">${d.price.toFixed(2)} €</div>
          <div class="flex gap-2 w-full">
            <button data-action="drink" data-payload="${d.id}|-1" class="bg-elevated flex-1 p-2 rounded-xl" style="font-size:20px; font-weight:bold;">-</button>
            <button data-action="drink" data-payload="${d.id}|1" style="background:var(--accent-glow); color:var(--accent);" class="flex-1 p-2 rounded-xl font-bold text-xl">+</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderSound() {
  const sounds = [
    {id:'horn', label:'Hupe', color:'var(--danger)'},
    {id:'impact', label:'Schlagschrauber', color:'var(--surface-elevated)'},
    {id:'alarm', label:'Bier-Alarm', color:'var(--warn)'},
    {id:'rev', label:'Begrenzer', color:'var(--accent)'},
    {id:'bass', label:'Bass Drop', color:'var(--surface-elevated)'},
    {id:'win', label:'Erfolg', color:'var(--ok)'},
  ];
  return `
    <header class="flex justify-between items-center py-2 mb-4">
      <h1 style="font-size: 24px;">SOUND & VIBES</h1>
    </header>

    <div class="bg-surface border rounded-2xl p-4 mb-6">
      <div class="flex items-center gap-4 mb-4">
        <div style="width:64px;height:64px;background:var(--accent);border-radius:16px;display:flex;align-items:center;justify-content:center;color:#fff;">🎵</div>
        <div>
          <div class="text-muted" style="font-size:10px; font-weight:bold; letter-spacing:1px;">JETZT LÄUFT</div>
          <div style="font-weight:bold; font-size:18px;">Schuppen Abriss Mix</div>
          <div class="text-accent" style="font-size:14px;">Spotify Playlist</div>
        </div>
      </div>
    </div>

    <h3 style="font-size: 18px; margin-bottom: 16px;">SOUNDBOARD</h3>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
      ${sounds.map(s => `
        <button data-action="play-sound" data-payload="${s.id}" class="border" style="background:${s.color}; height:96px; border-radius:16px; font-family:var(--font-display); font-weight:bold; font-size:18px; color:${s.color.includes('surface') ? 'var(--text)' : '#fff'};">
          ${s.label}
        </button>
      `).join('')}
    </div>
  `;
}

function renderCrew() {
  return `
    <header class="flex justify-between items-center py-2 mb-4">
      <h1 style="font-size: 24px;">CREW & SYSTEM</h1>
    </header>

    <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:24px;">
      <button class="border rounded-2xl p-4" style="background:rgba(37,211,102,0.1); color:#25D366; border-color:rgba(37,211,102,0.2); font-weight:bold;">WhatsApp</button>
      <button class="border rounded-2xl p-4" style="background:rgba(255,252,0,0.1); color:#D4D100; border-color:rgba(255,252,0,0.2); font-weight:bold;">Snapchat</button>
    </div>

    <div class="bg-surface border rounded-2xl overflow-hidden">
      <div class="flex justify-between items-center p-4" style="border-bottom: 1px solid var(--border);">
        <span style="font-weight:bold;">Erscheinungsbild</span>
        <select data-action="change-theme" style="background:var(--surface-elevated); color:var(--text); border:1px solid var(--border); padding:8px; border-radius:8px; outline:none;">
          <option value="system" ${state.theme==='system'?'selected':''}>System</option>
          <option value="dark" ${state.theme==='dark'?'selected':''}>Nachtschicht</option>
          <option value="light" ${state.theme==='light'?'selected':''}>Tageslicht</option>
        </select>
      </div>
      <div class="flex justify-between items-center p-4" style="border-bottom: 1px solid var(--border);">
        <span style="font-weight:bold;">Daten-Backup (JSON)</span>
        <button class="bg-elevated border" style="padding:6px 12px; border-radius:8px; font-size:12px;">Export</button>
      </div>
      <div class="flex justify-between items-center p-4 text-danger" style="font-weight:bold;" data-action="reset-data">
        <span>Demo-Daten laden</span>
      </div>
    </div>

    <div style="text-align:center; margin-top:32px; font-size:12px; color:var(--text-muted);">
      Schuppenwerkstatt v1.0.0 (Zero-Build)<br>Made with 🔧 & 🍺
    </div>
  `;
}

// --- 7. EVENT DELEGATION (Global Action Handler) ---
document.body.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;

  const action = btn.dataset.action;
  const payload = btn.dataset.payload;

  switch (action) {
    case 'nav':
      vibrate(10);
      currentTab = payload;
      renderApp();
      break;

    case 'toggle-status':
      vibrate(20);
      if(state.schuppenStatus === 'CLOSE') state.schuppenStatus = 'OPEN';
      else if(state.schuppenStatus === 'OPEN') state.schuppenStatus = 'WORK';
      else state.schuppenStatus = 'CLOSE';
      renderApp();
      break;

    case 'share-wa':
      const msg = `🚨 Schuppen ist ${state.schuppenStatus === 'OPEN' ? 'OFFEN' : 'ZU'}!\nAktion: ${state.activity}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
      break;

    case 'toggle-todo':
      vibrate(10);
      const todo = state.todos.find(t => t.id == payload);
      if(todo) todo.done = !todo.done;
      renderApp();
      break;

    case 'drink':
      const [id, deltaStr] = payload.split('|');
      const delta = parseInt(deltaStr);
      const drink = state.drinks.find(d => d.id === id);
      if(drink) {
        vibrate(delta > 0 ? 10 : 20);
        if(delta < 0 && drink.stock > 0) state.balance -= drink.price;
        drink.stock = Math.max(0, drink.stock + delta);
        renderApp();
      }
      break;

    case 'play-sound':
      playSynth(payload);
      break;

    case 'change-theme':
      // Handled via separate change event, but button clicks pass here
      break;

    case 'reset-data':
      if(confirm('Wirklich alles auf Demo-Daten zurücksetzen?')) {
        state = { ...defaultData };
        saveState();
        renderApp();
      }
      break;

    case 'open-mix-calc':
      openSheet(`
        <h2 style="text-align:center; margin-bottom:24px;">GEMISCH-RECHNER</h2>
        <div style="margin-bottom:16px;">
          <label style="font-size:12px; color:var(--text-muted); display:block; margin-bottom:8px;">Benzin (Liter)</label>
          <input type="number" id="mix-liters" value="5" style="text-align:center; font-family:var(--font-display); font-size:24px;">
        </div>
        <div style="display:flex; gap:8px; margin-bottom:32px;">
          ${['1:25','1:33','1:40','1:50'].map(r => `<button onclick="calcMix(${r.split(':')[1]})" class="bg-surface border" style="flex:1; padding:12px; border-radius:12px; font-weight:bold;">${r}</button>`).join('')}
        </div>
        <div style="text-align:center;">
          <span style="font-size:12px; color:var(--text-muted);">Benötigtes 2-Takt-Öl</span><br>
          <span id="mix-result" style="font-family:var(--font-display); font-size:64px; font-weight:bold; color:var(--accent);">100<span style="font-size:24px; color:var(--text);">ml</span></span>
        </div>
      `);
      break;
  }
});

document.body.addEventListener('input', e => {
  if (e.target.dataset.action === 'update-activity') {
    state.activity = e.target.value;
    saveState();
  }
});

document.body.addEventListener('change', e => {
  if (e.target.dataset.action === 'change-theme') {
    state.theme = e.target.value;
    applyTheme();
    saveState();
  }
});

// Global tool functions for sheets
window.calcMix = function(ratio) {
  vibrate(10);
  const liters = parseFloat(document.getElementById('mix-liters').value) || 0;
  const ml = Math.round((liters * 1000) / ratio);
  document.getElementById('mix-result').innerHTML = `${ml}<span style="font-size:24px; color:var(--text);">ml</span>`;
};

// --- 8. INITIALIZATION & SPLASH ---
function init() {
  applyTheme();
  renderApp();

  // Splash Screen Animation Sequence
  const splash = document.getElementById('splash');
  const container = document.getElementById('splash-logo-container');

  // Inject Sparks
  for(let i=0; i<14; i++) {
    const spark = document.createElement('div');
    spark.className = 'spark';
    const angle = (Math.PI * 2 / 14) * i;
    const velocity = 50 + Math.random() * 50;
    const tx = Math.cos(angle) * velocity;
    const ty = Math.sin(angle) * velocity;
    spark.style.animation = `sparkAnim 0.6s ease-out 0.8s forwards`;
    container.appendChild(spark);

    // Inject dynamic keyframe for this spark
    const style = document.createElement('style');
    style.innerHTML = `@keyframes sparkAnim { 0% { opacity:1; transform: translate(0,0) scale(1); } 100% { opacity:0; transform: translate(${tx}px, ${ty}px) scale(0); } }`;
    document.head.appendChild(style);
  }

  // Remove Splash
  setTimeout(() => {
    splash.style.opacity = '0';
    splash.style.transform = 'scale(1.1)';
    setTimeout(() => {
      splash.style.display = 'none';
      document.getElementById('app').style.display = 'flex';
      // Trigger entrance animation for content
      renderApp();
    }, 400);
  }, 2200);

  // Skip on click
  splash.addEventListener('click', () => {
    splash.style.display = 'none';
    document.getElementById('app').style.display = 'flex';
    renderApp();
  });
}

// Boot up
init();
