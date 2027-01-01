const PIXABAY_KEY = "59438551-69e62e067e14b6dd5307c132d";
const SUPA_URL = "https://" + "dwqbruxnlllxfvgqopjt.supabase.co";
const SUPA_KEY = "sb_publishable_uw446u5tD3d9HbbaFDEB-w_iiU5NMdc";
const sb = window.supabase.createClient(SUPA_URL, SUPA_KEY);
const DEFAULT_AVATAR = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiBmaWxsPSIjZmYzMzY2Ii8+PGNpcmNsZSBjeD0iMzIiIGN5PSIyNCIgcj0iMTIiIGZpbGw9IiNmZmYiLz48cGF0aCBkPSJNMTIgNTZjMC0xMSAxMC0xOCAyMC0xOHMyMCA3IDIwIDE4IiBmaWxsPSIjZmZmIi8+PC9zdmc+";

let currentUser = null;
let userBoards = [];
let currentPin = null;
let pinsRegistry = [];
let isAdmin = sessionStorage.getItem('pinaura_admin') === 'true';

function initTheme() {
  const saved = localStorage.getItem('pinaura_theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  const btn = document.getElementById('theme-btn');
  if (btn) btn.textContent = saved === 'dark' ? '☀️' : '🌙';
}
function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('pinaura_theme', next);
  const btn = document.getElementById('theme-btn');
  if (btn) btn.textContent = next === 'dark' ? '☀️' : '🌙';
}
initTheme();

function showSkeletons(count = 12) {
  const heights = new Array(220, 300, 180, 260, 340, 210);
  const grid = document.getElementById('grid');
  if (!grid) return;
  grid.innerHTML = Array.from({ length: count }, (_, i) => {
    const h = heights[i % heights.length];
    return '<div class="skeleton" style="height:' + h + 'px"></div>';
  }).join('');
}

if (isAdmin && document.getElementById('admin-banner')) {
  document.getElementById('admin-banner').style.display = 'flex';
}
document.addEventListener('click', () => {
  const menu = document.getElementById('account-menu');
  if (menu) menu.classList.remove('open');
});
function toggleMenu(e) {
  e.stopPropagation();
  const menu = document.getElementById('account-menu');
  if (menu) menu.classList.toggle('open');
}
// --- AUTHENTIFICATION & PROFILS ---
sb.auth.onAuthStateChange(async (_event, session) => {
  currentUser = session ? session.user : null;
  document.getElementById('btn-auth').style.display = currentUser ? "none" : "inline-block";
  document.getElementById('account-wrap').style.display = currentUser ? "inline-block" : "none";
  document.getElementById('btn-favs').style.display = currentUser ? "inline-block" : "none";
  document.getElementById('btn-create').style.display = currentUser ? "inline-block" : "none";
  if (document.getElementById('notif-btn')) {
    document.getElementById('notif-btn').style.display = currentUser ? "flex" : "none";
  }

  if (currentUser) {
    const profRes = await sb.from('user_profiles').select('is_blocked').eq('id', currentUser.id).single();
    if (profRes.data && profRes.data.is_blocked) {
      alert("Votre compte a été suspendu par l'administrateur.");
      await sb.auth.signOut();
      return;
    }
    await sb.from('user_profiles').upsert({ id: currentUser.id, email: currentUser.email });
    const av = currentUser.user_metadata?.avatar_url || DEFAULT_AVATAR;
    document.getElementById('nav-avatar').src = av;
    document.getElementById('modal-avatar').src = av;
    document.getElementById('profile-email').textContent = currentUser.email;
    await loadBoards();
    await loadNotificationsCount();
  }
});

function openAuth() { document.getElementById('auth-modal').classList.add('open'); }
function logoutUser() { sb.auth.signOut(); document.getElementById('profile-modal').classList.remove('open'); loadHome(false); }
function openProfileModal() { document.getElementById('profile-modal').classList.add('open'); }
function openUploadForm() { document.getElementById('draw-status').textContent = ""; document.getElementById('creator-modal').classList.add('open'); }

async function uploadFileToStorage(file, prefix) {
  const cleanName = prefix + "-" + Date.now() + "-" + file.name.replace(/[^a-zA-Z0-9.]/g, '');
  const up = await sb.storage.from('dessins').upload(cleanName, file);
  if (up.error) throw up.error;
  return sb.storage.from('dessins').getPublicUrl(cleanName).data.publicUrl;
}

async function handleAuth(mode) {
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-pass').value;
  const avatarFile = document.getElementById('auth-avatar').files[0];
  if (!email || password.length < 6) return alert("Entrez un e-mail valide et un mot de passe de 6 caractères minimum.");
  if (mode === 'login') {
    const res = await sb.auth.signInWithPassword({ email, password });
    if (res.error) return alert("Erreur : " + res.error.message);
  } else {
    let avatarUrl = DEFAULT_AVATAR;
    if (avatarFile) { try { avatarUrl = await uploadFileToStorage(avatarFile, "avatar"); } catch (e) {} }
    const res = await sb.auth.signUp({ email, password, options: { data: { avatar_url: avatarUrl } } });
    if (res.error) return alert("Erreur : " + res.error.message);
  }
  document.getElementById('auth-modal').classList.remove('open');
}

async function updateAvatar() {
  const file = document.getElementById('new-avatar').files[0];
  if (!file) return alert("Choisissez d'abord une photo.");
  try {
    const url = await uploadFileToStorage(file, "avatar");
    await sb.auth.updateUser({ data: { avatar_url: url } });
    document.getElementById('nav-avatar').src = url;
    document.getElementById('modal-avatar').src = url;
    alert("Photo de profil mise à jour !");
  } catch (e) { alert("Erreur : " + e.message); }
}

async function updatePassword() {
  const newPass = document.getElementById('new-pass').value;
  if (newPass.length < 6) return alert("6 caractères minimum.");
  const { error } = await sb.auth.updateUser({ password: newPass });
  if (error) return alert("Erreur : " + error.message);
  document.getElementById('new-pass').value = "";
  alert("Mot de passe modifié !");
}

// --- SYSTÈME DE NOTIFICATIONS (CLOCHE) ---
async function sendNotification(recipientId, type, pinTitle, customMsg = null) {
  if (!currentUser) return;
  if (recipientId && recipientId === currentUser.id) return;
  await sb.from('notifications').insert({
    recipient_id: recipientId || null,
    actor_email: currentUser.email.split('@')[0],
    type: type,
    pin_title: pinTitle || '',
    message: customMsg
  });
}

async function loadNotificationsCount() {
  if (!currentUser) return;
  const res = await sb.from('notifications').select('*').or('recipient_id.eq.' + currentUser.id + ',recipient_id.is.null').eq('is_read', false);
  const count = (res.data || []).length;
  const badge = document.getElementById('notif-badge');
  if (badge) {
    badge.style.display = count > 0 ? 'inline-block' : 'none';
    badge.textContent = count;
  }
}

async function openNotifications() {
  if (!currentUser) return openAuth();
  const modal = document.getElementById('notif-modal');
  const list = document.getElementById('notif-list');
  if (!modal || !list) return;
  modal.classList.add('open');
  list.innerHTML = '<p style="font-size:13px; color:var(--text-muted);">Chargement...</p>';

  const res = await sb.from('notifications').select('*').or('recipient_id.eq.' + currentUser.id + ',recipient_id.is.null').order('created_at', { ascending: false }).limit(40);
  const notifs = res.data || [];
  if (!notifs.length) {
    list.innerHTML = '<p style="font-size:13px; color:var(--text-muted);">Aucune notification pour le moment.</p>';
    return;
  }
  const icons = { like: '❤️', comment: '💬', save: '📌', download: '⬇️', admin: '📢' };
  const labels = { like: 'a aimé votre création', comment: 'a commenté votre création', save: 'a enregistré votre création', download: 'a téléchargé votre création', admin: 'Message Administrateur' };
  list.innerHTML = notifs.map(n => {
    const text = n.type === 'admin' ? n.message : '<strong>' + (n.actor_email || 'Un membre') + '</strong> ' + (labels[n.type] || '') + ' <em>"' + n.pin_title + '"</em>';
    return '<div style="background:var(--input-bg); padding:10px 14px; border-radius:14px; font-size:13px; display:flex; gap:10px; align-items:center;">' +
             '<span style="font-size:18px;">' + (icons[n.type] || '🔔') + '</span><div>' + text + '</div>' +
           '</div>';
  }).join('');
}

async function markAllNotifsRead() {
  if (!currentUser) return;
  await sb.from('notifications').update({ is_read: true }).eq('recipient_id', currentUser.id);
  const badge = document.getElementById('notif-badge');
  if (badge) badge.style.display = 'none';
}

// --- HISTORIQUE, TABLEAUX & ESPACE CRÉATEUR ---
function addToLocalList(key, pin) {
  let list = JSON.parse(localStorage.getItem(key) || "[]");
  localStorage.setItem(key, JSON.stringify([pin, ...list.filter(i => i.url !== pin.url)].slice(0, 100)));
}
function showHistory() {
  feedMode = 'none';
  document.getElementById('boards-bar').style.display = 'flex';
  document.getElementById('boards-bar').innerHTML = '<span style="font-weight:700;padding:6px 10px;">🕒 Mon Historique</span>';
  render(JSON.parse(localStorage.getItem('pinaura_history') || "[]"), false);
}
function showDownloads() {
  feedMode = 'none';
  document.getElementById('boards-bar').style.display = 'flex';
  document.getElementById('boards-bar').innerHTML = '<span style="font-weight:700;padding:6px 10px;">⬇️ Mes Téléchargements</span>';
  render(JSON.parse(localStorage.getItem('pinaura_downloads') || "[]"), false);
}

async function loadBoards() {
  let res = await sb.from('boards').select('*').order('created_at');
  let data = res.data || [];
  if (!data.length) {
    const ins = await sb.from('boards').insert({ user_id: currentUser.id, name: 'Mes Favoris' }).select();
    data = ins.data || [];
  }
  userBoards = data;
  document.getElementById('board-select').innerHTML = userBoards.map(b => '<option value="' + b.id + '">' + b.name + '</option>').join('');
}

async function createNewBoard() {
  const name = prompt("Nom du nouveau tableau :");
  if (!name || !name.trim()) return;
  await sb.from('boards').insert({ user_id: currentUser.id, name: name.trim() });
  await loadBoards(); showFavorites();
}

async function showFavorites(boardId) {
  feedMode = 'none';
  document.getElementById('boards-bar').style.display = 'flex';
  let html = '<button class="chip" onclick="createNewBoard()">+ Nouveau Tableau</button><button class="chip ' + (!boardId ? 'active' : '') + '" onclick="showFavorites()">Tous mes favoris</button>';
  userBoards.forEach(b => { html += '<button class="chip ' + (boardId === b.id ? 'active' : '') + '" onclick="showFavorites(\'' + b.id + '\')">' + b.name + '</button>'; });
  document.getElementById('boards-bar').innerHTML = html;
  let query = sb.from('saved_pins').select('*').order('created_at', { ascending: false });
  if (boardId) query = query.eq('board_id', boardId);
  const res = await query;
  render((res.data || []).map(p => ({ title: p.title, tag: p.tag, url: p.image_url })), false);
}

async function quickSave(e, idx) {
  e.stopPropagation();
  if (!currentUser) return openAuth();
  const pin = pinsRegistry[idx];
  if (!pin) return;
  await sb.from('saved_pins').insert({ user_id: currentUser.id, board_id: userBoards[0]?.id || null, title: pin.title, tag: pin.tag, image_url: pin.url });
  if (pin.author_id) await sendNotification(pin.author_id, 'save', pin.title);
  e.target.textContent = "Enregistré ✓";
  setTimeout(() => e.target.textContent = "❤️ Enregistrer", 1500);
}

async function saveCurrentPin() {
  if (!currentUser) { document.getElementById('modal').classList.remove('open'); return openAuth(); }
  await sb.from('saved_pins').insert({ user_id: currentUser.id, board_id: document.getElementById('board-select').value, title: currentPin.title, tag: currentPin.tag, image_url: currentPin.url });
  if (currentPin.author_id) await sendNotification(currentPin.author_id, 'save', currentPin.title);
  alert("Image enregistrée !");
}

async function openCreator() {
  if (!currentUser) return openAuth();
  feedMode = 'none';
  document.getElementById('boards-bar').style.display = 'flex';
  document.getElementById('boards-bar').innerHTML = '<span style="font-weight:700;padding:6px 10px;">🎨 Mes Publications (' + currentUser.email + ')</span><button class="btn btn-primary" onclick="openUploadForm()">+ Publier un dessin</button>';
  showSkeletons(8);

  const res = await sb.from('public_pins').select('*').eq('author_email', currentUser.email).order('created_at', { ascending: false });
  const myPins = (res.data || []).map(p => ({ id: p.id, title: p.title, tag: p.tag, url: p.image_url, author_id: p.author_id, author_email: p.author_email, isMine: true }));

  if (!myPins.length) {
    document.getElementById('grid').innerHTML = '<p style="padding:20px; column-span:all;">Vous n\'avez pas encore publié de création. Cliquez sur <strong>+ Publier un dessin</strong> !</p>';
  } else {
    render(myPins, false);
  }

  const inspRes = await sb.from('public_pins').select('*').neq('author_email', currentUser.email).order('created_at', { ascending: false }).limit(24);
  const inspPins = (inspRes.data || []).map(p => ({ id: p.id, title: p.title, tag: p.tag, url: p.image_url, author_id: p.author_id, author_email: p.author_email }));
  if (inspPins.length) {
    document.getElementById('grid').insertAdjacentHTML('beforeend', '<div style="column-span:all; padding:24px 10px 10px; border-top:1px solid var(--border); margin-top:16px;"><h3>✨ Alors vos inspirations</h3><p style="font-size:13px; color:var(--text-muted);">Découvrez les créations et images de la communauté</p></div>');
    render(inspPins, true);
  }
}
// --- PUBLICATION SÉCURISÉE ---
function checkImageSafetyLocal(file, title) {
  if (/(sexe|porn|xxx|nude|nu|hentai|nsfw|erotique)/i.test(title + file.name)) return false;
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, 64, 64);
      const data = ctx.getImageData(0, 0, 64, 64).data;
      let skin = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i+1], b = data[i+2];
        if (r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15) skin++;
      }
      resolve((skin / 4096) < 0.62);
    };
    img.onerror = () => resolve(false);
    img.src = URL.createObjectURL(file);
  });
}

async function uploadDrawing() {
  const file = document.getElementById('draw-file').files[0];
  const title = document.getElementById('draw-title').value.trim();
  const tag = document.getElementById('draw-tag').value;
  const status = document.getElementById('draw-status');
  const btn = document.getElementById('btn-upload');
  if (!file || !title) { status.textContent = "Choisissez une image et un titre."; return; }
  btn.disabled = true; status.textContent = "Vérification en cours...";
  try {
    if (!(await checkImageSafetyLocal(file, title))) { status.textContent = "❌ Contenu inapproprié détecté."; btn.disabled = false; return; }
    status.textContent = "Publication sur PinAura...";
    const publicUrl = await uploadFileToStorage(file, "dessin");
    const ins = await sb.from('public_pins').insert({ title, tag, image_url: publicUrl, source: 'createur', author_email: currentUser.email, author_id: currentUser.id });
    if (ins.error) throw ins.error;
    document.getElementById('creator-modal').classList.remove('open');
    alert("Dessin publié avec succès !"); openCreator();
  } catch (err) { status.textContent = "Erreur : " + err.message; }
  btn.disabled = false;
}

// --- EXPLORATEUR DES 500 THÈMES ---
const BASE_TOPICS = new Array(
  "Art", "Dessin", "Manga", "Anime", "Architecture", "Design", "Nature", "Voiture", "Mode", "Cuisine",
  "Tatouage", "Peinture", "Aquarelle", "Croquis", "Portrait", "Paysage", "Espace", "Galaxie", "Animaux", "Chat",
  "Chien", "Loup", "Dragon", "Cyberpunk", "Néon", "Minimaliste", "Vintage", "Rétro", "Intérieur", "Décoration",
  "Salon", "Chambre", "Jardin", "Fleurs", "Forêt", "Océan", "Montagne", "Coucher de soleil", "Nuit", "Pluie",
  "Photographie", "Noir et blanc", "Street Art", "Graffiti", "Logo", "Typographie", "Affiche", "Illustration", "3D", "Abstrait",
  "Géométrique", "Mandala", "Origami", "Céramique", "Sculpture", "Bijoux", "Montre", "Sneakers", "Coiffure", "Maquillage",
  "Ongles", "Mariage", "Robe", "Costume", "Voyage", "Japon", "Paris", "New York", "Afrique", "Plage",
  "Camping", "Moto", "Avion", "Bateau", "Train", "Robot", "IA", "Futuriste", "Jeux vidéo", "Fantasy",
  "Médiéval", "Château", "Chevalier", "Magie", "Fée", "Sorcière", "Horreur", "Gothique", "Steampunk", "Kawaii",
  "Chibi", "Bande dessinée", "Comics", "Super-héros", "Pixel Art", "Caricature", "Calligraphie", "Papier peint", "Fond d'écran", "Citation"
);
const ALL_500_THEMES = [];
const STYLES = new Array("", " Moderne", " Esthétique", " Créatif", " Artistique");
STYLES.forEach(s => BASE_TOPICS.forEach(t => ALL_500_THEMES.push(t + s)));

function openThemesExplorer() {
  const modal = document.getElementById('themes-modal');
  if (!modal) return;
  modal.classList.add('open');
  document.getElementById('theme-filter-input').value = '';
  filterThemesList('');
}

function filterThemesList(query) {
  const list = document.getElementById('themes-grid-list');
  if (!list) return;
  const q = query.trim().toLowerCase();
  const filtered = q ? ALL_500_THEMES.filter(t => t.toLowerCase().includes(q)) : ALL_500_THEMES;
  list.innerHTML = filtered.slice(0, 150).map(t =>
    '<button class="chip" onclick="selectTheme(\'' + t.replace(/'/g, "\\'") + '\')">' + t + '</button>'
  ).join('') + (filtered.length > 150 ? '<p style="width:100%; font-size:12px; color:var(--text-muted); padding-top:6px;">Tapez un mot-clé ci-dessus pour filtrer les ' + filtered.length + ' thèmes...</p>' : '');
}

function selectTheme(theme) {
  document.getElementById('themes-modal').classList.remove('open');
  searchLive(theme, false);
}
// --- DÉFILEMENT INFINI ILLIMITÉ (SANS LIMITE DE 300) ---
let feedMode = 'home';
let currentQuery = '';
let currentPage = 1;
let isLoadingMore = false;
let hasMore = true;
let renderedUrls = new Set();

function toggleLoader(show) {
  const el = document.getElementById('scroll-loader');
  if (el) el.style.display = show ? 'block' : 'none';
}

async function fetchInfiniteDiscovery(page) {
  const topic = ALL_500_THEMES[(page * 7) % ALL_500_THEMES.length];
  const pApi = "https://" + "pixa" + "bay" + ".com/api/?key=";
  try {
    const data = await fetch(pApi + PIXABAY_KEY + '&q=' + encodeURIComponent(topic) + '&image_type=all&lang=fr&per_page=30&page=' + Math.max(1, page % 10)).then(r => r.json());
    return (data.hits || []).map(p => ({ title: (p.tags?.split(',')[0] || topic).trim(), tag: topic.split(' ')[0], url: p.webformatURL }));
  } catch (e) { return []; }
}

async function loadHome(append = false) {
  if (!append) {
    feedMode = 'home';
    currentPage = 1;
    hasMore = true;
    renderedUrls.clear();
    pinsRegistry = [];
    document.getElementById('boards-bar').style.display = 'none';
    const cached = JSON.parse(localStorage.getItem('pinaura_home_cache') || "[]");
    if (cached.length) render(cached, false);
    else showSkeletons(15);
  }
  if (isLoadingMore) return;
  isLoadingMore = true;
  if (append) toggleLoader(true);

  const limit = 40;
  const from = (currentPage - 1) * limit;
  const to = from + limit - 1;
  let newPins = [];

  try {
    const res = await sb.from('public_pins').select('*').order('created_at', { ascending: false }).range(from, to);
    if (res.data && res.data.length) {
      newPins = res.data.map(p => ({ id: p.id, title: p.title, tag: p.tag, url: p.image_url, author_id: p.author_id, author_email: p.author_email }));
      if (!append) localStorage.setItem('pinaura_home_cache', JSON.stringify(newPins));
    }
  } catch (e) {}

  if (!newPins.length) newPins = await fetchInfiniteDiscovery(currentPage);

  if (newPins.length) {
    render(newPins, append || renderedUrls.size > 0);
    currentPage++;
  }
  isLoadingMore = false;
  toggleLoader(false);
}

async function filterCreator() {
  feedMode = 'none';
  document.getElementById('boards-bar').style.display = 'none';
  showSkeletons(12);
  const res = await sb.from('public_pins').select('*').eq('source', 'createur').order('created_at', { ascending: false });
  render((res.data || []).map(p => ({ id: p.id, title: p.title, tag: p.tag, url: p.image_url, author_id: p.author_id, author_email: p.author_email })), false);
}

async function searchLive(query, append = false) {
  document.getElementById('boards-bar').style.display = 'none';
  if (!query || !query.trim()) return loadHome(false);
  if (!append) {
    feedMode = 'search';
    currentQuery = query.trim();
    currentPage = 1;
    hasMore = true;
    renderedUrls.clear();
    pinsRegistry = [];
    document.getElementById('search').value = currentQuery;
    showSkeletons(12);
  }
  if (isLoadingMore) return;
  isLoadingMore = true;
  if (append) toggleLoader(true);

  const pApi = "https://" + "pixa" + "bay" + ".com/api/?key=";
  const wApi = "https://" + "commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=filetype:bitmap+";
  const offset = (currentPage - 1) * 15;

  const settled = await Promise.allSettled([
    fetch(pApi + PIXABAY_KEY + '&q=' + encodeURIComponent(currentQuery) + '&image_type=all&lang=fr&per_page=30&page=' + currentPage).then(r => r.json()),
    fetch(wApi + encodeURIComponent(currentQuery) + '&gsrnamespace=6&gsrlimit=15&gsroffset=' + offset + '&prop=imageinfo&iiprop=url&iiurlwidth=600&format=json&origin=*').then(r => r.json())
  ]);

  let results = [];
  if (settled[0].status === 'fulfilled' && settled[0].value.hits) {
    settled[0].value.hits.forEach(p => results.push({ title: (p.tags?.split(',')[0] || currentQuery).trim(), tag: currentQuery, url: p.webformatURL }));
  }
  if (settled[1].status === 'fulfilled' && settled[1].value.query?.pages) {
    Object.values(settled[1].value.pages).forEach(v => { if (v.imageinfo?.[0]?.thumburl) results.push({ title: v.title.replace("File:", "").split(".")[0].slice(0, 35), tag: "wikimedia", url: v.imageinfo[0].thumburl }); });
  }
  if (!results.length) hasMore = false;
  render(results, append);
  currentPage++;
  isLoadingMore = false;
  toggleLoader(false);
}

// --- LIKES & COMMENTAIRES (100% ISOLÉS PAR IMAGE) ---
function getPinKey(pin) {
  return pin.id ? 'id:' + pin.id : 'url:' + pin.url;
}

async function openPinByIndex(idx) {
  const pin = pinsRegistry[idx];
  if (!pin) return;
  currentPin = pin;
  addToLocalList('pinaura_history', currentPin);
  document.getElementById('modal-img').src = pin.url;
  document.getElementById('modal-title').textContent = pin.title;
  document.getElementById('btn-like').innerHTML = '🤍 <span id="like-count">0</span>';
  document.getElementById('comment-count').textContent = '0';
  document.getElementById('comments-list').innerHTML = '<p style="font-size:12px; color:var(--text-muted);">Chargement...</p>';
  document.getElementById('modal').classList.add('open');
  await loadSocialData(getPinKey(currentPin));
}
async function loadSocialData(pinKey) {
  const likesRes = await sb.from('public_likes').select('*').eq('pin_url', pinKey);
  const likes = likesRes.data || [];
  const isLiked = currentUser && likes.some(l => l.user_id === currentUser.id);
  document.getElementById('btn-like').innerHTML = (isLiked ? '❤️ ' : '🤍 ') + '<span id="like-count">' + likes.length + '</span>';

  const comRes = await sb.from('public_comments').select('*').eq('pin_url', pinKey).order('created_at', { ascending: true });
  const comments = comRes.data || [];
  document.getElementById('comment-count').textContent = comments.length;
  const list = document.getElementById('comments-list');

  if (!comments.length) {
    list.innerHTML = '<p style="font-size:12px; color:var(--text-muted);">Soyez le premier à commenter !</p>';
    return;
  }
  list.innerHTML = comments.map(c => {
    const canDel = (currentUser && currentUser.id === c.user_id) || isAdmin;
    const delBtn = canDel ? '<button onclick="deleteComment(\'' + c.id + '\')" style="background:none;border:none;color:#ef4444;cursor:pointer;font-size:11px;margin-left:8px;">Supprimer</button>' : '';
    return '<div style="background:var(--input-bg); padding:10px 14px; border-radius:14px; font-size:13px;"><div style="display:flex; justify-content:space-between; margin-bottom:2px;"><strong style="font-size:12px;">' + c.author_name + '</strong>' + delBtn + '</div><span>' + c.content.replace(/</g, "&lt;") + '</span></div>';
  }).join('');
}

async function toggleLike() {
  if (!currentUser) { document.getElementById('modal').classList.remove('open'); return openAuth(); }
  const pinKey = getPinKey(currentPin);
  const check = await sb.from('public_likes').select('id').eq('pin_url', pinKey).eq('user_id', currentUser.id);
  if (check.data && check.data.length) {
    await sb.from('public_likes').delete().eq('pin_url', pinKey).eq('user_id', currentUser.id);
  } else {
    await sb.from('public_likes').insert({ pin_url: pinKey, user_id: currentUser.id });
    if (currentPin.author_id) await sendNotification(currentPin.author_id, 'like', currentPin.title);
  }
  await loadSocialData(pinKey);
}

async function postComment() {
  if (!currentUser) { document.getElementById('modal').classList.remove('open'); return openAuth(); }
  const input = document.getElementById('comment-input');
  const content = input.value.trim();
  if (!content) return;
  const pinKey = getPinKey(currentPin);
  input.value = '';
  await sb.from('public_comments').insert({ pin_url: pinKey, user_id: currentUser.id, author_name: currentUser.email.split('@')[0], content: content });
  if (currentPin.author_id) await sendNotification(currentPin.author_id, 'comment', currentPin.title);
  await loadSocialData(pinKey);
}

async function deleteComment(id) {
  await sb.from('public_comments').delete().eq('id', id);
  await loadSocialData(getPinKey(currentPin));
}

// --- PANNEAU ADMINISTRATEUR COMPLET ---
async function checkAdminTrigger(val) {
  if (val.trim().toLowerCase() === "admin/honneurdorlose") {
    document.getElementById('search').value = "";
    const code = prompt("Code secret Administrateur :");
    if (!code) return true;
    if (code.trim() === "honneurdorlose109212109210") {
      isAdmin = true; sessionStorage.setItem('pinaura_admin', 'true');
      document.getElementById('admin-banner').style.display = 'flex';
      loadHome(false);
    } else alert("Code incorrect.");
    return true;
  }
  return false;
}

function exitAdmin() { isAdmin = false; sessionStorage.removeItem('pinaura_admin'); document.getElementById('admin-banner').style.display = 'none'; loadHome(false); }
async function adminDelete(e, id) { e.stopPropagation(); if (!confirm("Supprimer cette image ?")) return; await sb.from('public_pins').delete().eq('id', id); e.target.closest('.pin').remove(); }

async function adminTabStats() {
  const modal = document.getElementById('admin-modal'), body = document.getElementById('admin-modal-body');
  document.getElementById('admin-modal-title').textContent = "📊 Statistiques du site";
  modal.classList.add('open');
  body.innerHTML = "<p>Calcul en cours...</p>";
  const today = new Date().toISOString().split('T')[0];
  const [totalRes, todayRes, usersRes] = await Promise.all([
    sb.from('public_pins').select('*', { count: 'exact', head: true }),
    sb.from('public_pins').select('*', { count: 'exact', head: true }).gte('created_at', today),
    sb.from('user_profiles').select('*', { count: 'exact', head: true })
  ]);
  body.innerHTML =
    '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px,1fr)); gap:12px;">' +
      '<div style="background:var(--input-bg); padding:16px; border-radius:16px;"><h4>🖼️ Total Images</h4><p style="font-size:26px; font-weight:800; color:#ff3366;">' + (totalRes.count || 0) + '</p></div>' +
      '<div style="background:var(--input-bg); padding:16px; border-radius:16px;"><h4>📥 Entrées Aujourd\'hui</h4><p style="font-size:26px; font-weight:800; color:#7928ca;">+' + (todayRes.count || 0) + '</p></div>' +
      '<div style="background:var(--input-bg); padding:16px; border-radius:16px;"><h4>👥 Membres Inscrits</h4><p style="font-size:26px; font-weight:800;">' + (usersRes.count || 0) + '</p></div>' +
    '</div>';
}

async function adminTabUsers() {
  const modal = document.getElementById('admin-modal'), body = document.getElementById('admin-modal-body');
  document.getElementById('admin-modal-title').textContent = "👥 Gestion des Utilisateurs";
  modal.classList.add('open');
  body.innerHTML = "<p>Chargement des comptes...</p>";
  const res = await sb.from('user_profiles').select('*').order('created_at', { ascending: false });
  const users = res.data || [];
  if (!users.length) { body.innerHTML = "<p>Aucun utilisateur enregistré.</p>"; return; }
  body.innerHTML = users.map(u =>
    '<div style="background:var(--input-bg); padding:12px; border-radius:14px; display:flex; justify-content:space-between; align-items:center; gap:8px;">' +
      '<div><strong>' + u.email + '</strong><p style="font-size:11px; color:var(--text-muted);">Statut : ' + (u.is_blocked ? '🚫 Bloqué' : '✅ Actif') + '</p></div>' +
      '<button class="btn ' + (u.is_blocked ? 'btn-primary' : 'btn-danger') + '" onclick="toggleBlockUser(\'' + u.id + '\',' + !u.is_blocked + ')">' + (u.is_blocked ? 'Débloquer' : 'Bloquer') + '</button>' +
    '</div>'
  ).join('');
}

async function toggleBlockUser(userId, blockState) {
  await sb.from('user_profiles').update({ is_blocked: blockState }).eq('id', userId);
  adminTabUsers();
}

async function adminTabFriends() {
  const modal = document.getElementById('admin-modal'), body = document.getElementById('admin-modal-body');
  document.getElementById('admin-modal-title').textContent = "🎨 Publications des Membres / Amis";
  modal.classList.add('open');
  body.innerHTML = "<p>Chargement des créations...</p>";
  const res = await sb.from('public_pins').select('*').eq('source', 'createur').order('created_at', { ascending: false });
  const pins = res.data || [];
  if (!pins.length) { body.innerHTML = "<p>Aucune publication de membre.</p>"; return; }
  body.innerHTML = pins.map(p =>
    '<div style="background:var(--input-bg); padding:10px; border-radius:14px; display:flex; align-items:center; gap:12px;">' +
      '<img src="' + p.image_url + '" style="width:54px; height:54px; border-radius:10px; object-fit:cover;">' +
      '<div style="flex:1;"><strong>' + p.title + '</strong><p style="font-size:12px; color:#ff3366;">Publié par : ' + (p.author_email || 'Inconnu') + '</p></div>' +
      '<button class="btn btn-danger" onclick="adminDeleteFromModal(\'' + p.id + '\')">Supprimer</button>' +
    '</div>'
  ).join('');
}

async function adminDeleteFromModal(id) {
  if (!confirm("Supprimer cette publication ?")) return;
  await sb.from('public_pins').delete().eq('id', id);
  adminTabFriends();
}

async function adminSendGlobalMsg() {
  const msg = prompt("Message officiel à envoyer à tous les utilisateurs :");
  if (!msg || !msg.trim()) return;
  await sb.from('notifications').insert({ recipient_id: null, actor_email: 'Administrateur', type: 'admin', message: msg.trim() });
  alert("Message envoyé dans la cloche de tous les utilisateurs !");
}

async function downloadDirect() {
  const btn = document.getElementById('modal-dl'); btn.textContent = "Téléchargement..."; addToLocalList('pinaura_downloads', currentPin);
  if (currentPin.author_id) await sendNotification(currentPin.author_id, 'download', currentPin.title);
  try {
    const blob = await (await fetch(currentPin.url)).blob();
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = currentPin.title.toLowerCase().replace(/[^a-z0-9]/g, '-') + '.jpg';
    document.body.appendChild(a); a.click(); a.remove();
  } catch (e) { window.open(currentPin.url, '_blank'); }
  btn.textContent = "Télécharger";
}

function render(pins, append = false) {
  const grid = document.getElementById('grid');
  if (!append) { renderedUrls.clear(); pinsRegistry = []; }
  const unique = (pins || []).filter(p => p.url && !renderedUrls.has(p.url) && renderedUrls.add(p.url));

  if (!unique.length && !append) {
    grid.innerHTML = '<p style="padding:20px">Aucune image ici pour le moment.</p>';
    return;
  }
  const html = unique.map(p => {
    const idx = pinsRegistry.push(p) - 1;
    const del = ((isAdmin || p.isMine) && p.id) ? '<button class="pin-del" onclick="adminDelete(event,\'' + p.id + '\')">🗑️ Supprimer</button>' : '';
async function downloadDirect() {
  const btn = document.getElementById('modal-dl');
  btn.textContent = "Téléchargement...";
  addToLocalList('pinaura_downloads', currentPin);
  if (currentPin.author_id) await sendNotification(currentPin.author_id, 'download', currentPin.title);
  try {
    const blob = await (await fetch(currentPin.url)).blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = currentPin.title.toLowerCase().replace(/[^a-z0-9]/g, '-') + '.jpg';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch (e) {
    window.open(currentPin.url, '_blank');
  }
  btn.textContent = "Télécharger";
}

function render(pins, append = false) {
  const grid = document.getElementById('grid');
  if (!append) { renderedUrls.clear(); pinsRegistry = []; }
  const unique = (pins || []).filter(p => p.url && !renderedUrls.has(p.url) && renderedUrls.add(p.url));

  if (!unique.length && !append) {
    grid.innerHTML = '<p style="padding:20px">Aucune image ici pour le moment.</p>';
    return;
  }

  const html = unique.map(p => {
    const idx = pinsRegistry.push(p) - 1;
    const del = ((isAdmin || p.isMine) && p.id) ? '<button class="pin-del" onclick="adminDelete(event,\'' + p.id + '\')">🗑️ Supprimer</button>' : '';
    return '<div class="pin" onclick="openPinByIndex(' + idx + ')">' +
             del +
             '<button class="pin-save" onclick="quickSave(event,' + idx + ')">❤️ Enregistrer</button>' +
             '<div class="pin-img-wrap">' +
               '<img src="' + p.url + '" alt="" loading="lazy" onerror="this.closest(\'.pin\').remove()">' +
               '<div class="pin-overlay"></div>' +
             '</div>' +
             '<div class="pin-info">' +
               '<span class="pin-title">' + (p.title || 'Inspiration') + '</span>' +
               '<span class="pin-tag">#' + (p.tag || 'pinaura') + '</span>' +
             '</div>' +
           '</div>';
  }).join('');

  if (append) grid.insertAdjacentHTML('beforeend', html);
  else grid.innerHTML = html;
}
window.addEventListener('scroll', () => {
  if (isLoadingMore || !hasMore) return;
  if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 600) {
    if (feedMode === 'home') loadHome(true);
    else if (feedMode === 'search') searchLive(currentQuery, true);
  }
});

document.getElementById('search').addEventListener('keydown', async e => {
  if (e.key === 'Enter') {
    if (await checkAdminTrigger(e.target.value)) return;
    searchLive(e.target.value, false);
  }
});

loadHome(false);

