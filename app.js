const PIXABAY_KEY = "59438551-69e62e067e14b6dd5307c132d";
const SUPA_URL = "https://" + "dwqbruxnlllxfvgqopjt.supabase.co";
const SUPA_KEY = "sb_publishable_uw446u5tD3d9HbbaFDEB-w_iiU5NMdc";
const sb = window.supabase.createClient(SUPA_URL, SUPA_KEY);
const DEFAULT_AVATAR = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiBmaWxsPSIjZmYzMzY2Ii8+PGNpcmNsZSBjeD0iMzIiIGN5PSIyNCIgcj0iMTIiIGZpbGw9IiNmZmYiLz48cGF0aCBkPSJNMTIgNTZjMC0xMSAxMC0xOCAyMC0xOHMyMCA3IDIwIDE4IiBmaWxsPSIjZmZmIi8+PC9zdmc+";

let currentUser = null;
let userBoards = [];
let currentPin = null;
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
  document.getElementById('grid').innerHTML = Array.from({ length: count }, (_, i) => {
    const h = heights[i % heights.length];
    return '<div class="skeleton" style="height:' + h + 'px"></div>';
  }).join('');
}

if (isAdmin) document.getElementById('admin-banner').style.display = 'flex';
document.addEventListener('click', () => document.getElementById('account-menu').classList.remove('open'));
function toggleMenu(e) { e.stopPropagation(); document.getElementById('account-menu').classList.toggle('open'); }
sb.auth.onAuthStateChange(async (_event, session) => {
  currentUser = session ? session.user : null;
  document.getElementById('btn-auth').style.display = currentUser ? "none" : "inline-block";
  document.getElementById('account-wrap').style.display = currentUser ? "inline-block" : "none";
  document.getElementById('btn-favs').style.display = currentUser ? "inline-block" : "none";
  document.getElementById('btn-create').style.display = currentUser ? "inline-block" : "none";
  if (currentUser) {
    const av = currentUser.user_metadata?.avatar_url || DEFAULT_AVATAR;
    document.getElementById('nav-avatar').src = av;
    document.getElementById('modal-avatar').src = av;
    document.getElementById('profile-email').textContent = currentUser.email;
    await loadBoards();
  }
});

function openAuth() { document.getElementById('auth-modal').classList.add('open'); }
function logoutUser() { sb.auth.signOut(); document.getElementById('profile-modal').classList.remove('open'); loadHome(); }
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

function addToLocalList(key, pin) {
  let list = JSON.parse(localStorage.getItem(key) || "[]");
  localStorage.setItem(key, JSON.stringify([pin, ...list.filter(i => i.url !== pin.url)].slice(0, 100)));
}
function showHistory() {
  document.getElementById('boards-bar').style.display = 'flex';
  document.getElementById('boards-bar').innerHTML = '<span style="font-weight:700;padding:6px 10px;">🕒 Mon Historique</span>';
  render(JSON.parse(localStorage.getItem('pinaura_history') || "[]"));
}
function showDownloads() {
  document.getElementById('boards-bar').style.display = 'flex';
  document.getElementById('boards-bar').innerHTML = '<span style="font-weight:700;padding:6px 10px;">⬇️ Mes Téléchargements</span>';
  render(JSON.parse(localStorage.getItem('pinaura_downloads') || "[]"));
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
  document.getElementById('boards-bar').style.display = 'flex';
  let html = '<button class="chip" onclick="createNewBoard()">+ Nouveau Tableau</button><button class="chip ' + (!boardId ? 'active' : '') + '" onclick="showFavorites()">Tous mes favoris</button>';
  userBoards.forEach(b => { html += '<button class="chip ' + (boardId === b.id ? 'active' : '') + '" onclick="showFavorites(\'' + b.id + '\')">' + b.name + '</button>'; });
  document.getElementById('boards-bar').innerHTML = html;
  let query = sb.from('saved_pins').select('*').order('created_at', { ascending: false });
  if (boardId) query = query.eq('board_id', boardId);
  const res = await query;
  render((res.data || []).map(p => ({ title: p.title, tag: p.tag, url: p.image_url })));
}
async function quickSave(e, url, title, tag) {
  e.stopPropagation();
  if (!currentUser) return openAuth();
  await sb.from('saved_pins').insert({ user_id: currentUser.id, board_id: userBoards[0]?.id || null, title, tag, image_url: url });
  e.target.textContent = "Enregistré ✓";
  setTimeout(() => e.target.textContent = "❤️ Enregistrer", 1500);
}

function getPinKey(pin) {
  return (pin.url || '') + '::' + (pin.title || '');
}

function getPinKey(pin) {
  return (pin.url || '') + '::' + (pin.title || '');
}

async function openModal(url, title, tag) {
  currentPin = { url, title, tag };
  addToLocalList('pinaura_history', currentPin);
  document.getElementById('modal-img').src = url;
  document.getElementById('modal-title').textContent = title;
  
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
  const likeBtn = document.getElementById('btn-like');
  likeBtn.innerHTML = (isLiked ? '❤️ ' : '🤍 ') + '<span id="like-count">' + likes.length + '</span>';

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
    return '<div style="background:var(--input-bg); padding:10px 14px; border-radius:14px; font-size:13px;">' +
             '<div style="display:flex; justify-content:space-between; margin-bottom:2px;">' +
               '<strong style="font-size:12px;">' + c.author_name + '</strong>' + delBtn +
             '</div>' +
             '<span>' + c.content.replace(/</g, "&lt;") + '</span>' +
           '</div>';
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
  }
  await loadSocialData(pinKey);
}

async function postComment() {
  if (!currentUser) { document.getElementById('modal').classList.remove('open'); return openAuth(); }
  const input = document.getElementById('comment-input');
  const content = input.value.trim();
  if (!content) return;
  const pinKey = getPinKey(currentPin);
  const authorName = currentUser.email.split('@')[0];
  input.value = '';
  await sb.from('public_comments').insert({
    pin_url: pinKey,
    user_id: currentUser.id,
    author_name: authorName,
    content: content
  });
  await loadSocialData(pinKey);
}

async function deleteComment(id) {
  await sb.from('public_comments').delete().eq('id', id);
  await loadSocialData(getPinKey(currentPin));
}

async function openCreator() {
  if (!currentUser) return openAuth();
  document.getElementById('boards-bar').style.display = 'flex';
  document.getElementById('boards-bar').innerHTML = '<span style="font-weight:700;padding:6px 10px;">🎨 Mon Espace Créateur (' + currentUser.email + ')</span><button class="btn btn-primary" onclick="openUploadForm()">+ Publier un dessin</button>';
  showSkeletons(12);
  const res = await sb.from('public_pins').select('*').eq('author_email', currentUser.email).order('created_at', { ascending: false });
  const myPins = res.data || [];
  if (!myPins.length) { document.getElementById('grid').innerHTML = '<p style="padding:20px">Aucun dessin publié. Cliquez sur <strong>+ Publier un dessin</strong> !</p>'; return; }
  render(myPins.map(p => ({ id: p.id, title: p.title, tag: p.tag, url: p.image_url, isMine: true })));
}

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
    const ins = await sb.from('public_pins').insert({ title, tag, image_url: publicUrl, source: 'createur', author_email: currentUser.email });
    if (ins.error) throw ins.error;
    document.getElementById('creator-modal').classList.remove('open');
    alert("Dessin publié avec succès !"); openCreator();
  } catch (err) { status.textContent = "Erreur : " + err.message; }
  btn.disabled = false;
}
// --- VARIABLES DÉFILEMENT INFINI & CACHE ---
let feedMode = 'home';
let currentQuery = '';
let currentPage = 1;
let isLoadingMore = false;
let hasMore = true;
let renderedUrls = new Set();
const FALLBACK_TOPICS = new Array('art illustration', 'design architecture', 'nature paysage', 'dessin manga', 'photographie', 'voiture moderne');

function toggleLoader(show) {
  const el = document.getElementById('scroll-loader');
  if (el) el.style.display = show ? 'block' : 'none';
}

async function fetchInfiniteDiscovery(page) {
  const topic = FALLBACK_TOPICS[page % FALLBACK_TOPICS.length];
  const pApi = "https://" + "pixa" + "bay" + ".com/api/?key=";
  try {
    const data = await fetch(pApi + PIXABAY_KEY + '&q=' + encodeURIComponent(topic) + '&image_type=all&lang=fr&per_page=30&page=' + Math.ceil(page / 2)).then(r => r.json());
    return (data.hits || []).map(p => ({ title: (p.tags?.split(',')[0] || topic).trim(), tag: topic.split(' ')[0], url: p.webformatURL }));
  } catch (e) { return []; }
}

async function loadHome(append = false) {
  if (!append) {
    feedMode = 'home';
    currentPage = 1;
    hasMore = true;
    renderedUrls.clear();
    document.getElementById('boards-bar').style.display = 'none';

    const cached = JSON.parse(localStorage.getItem('pinaura_home_cache') || "[]");
    if (cached.length) {
      render(cached, false);
    } else {
      showSkeletons(15);
    }
  }

  if (isLoadingMore) return;
  isLoadingMore = true;
  if (append) toggleLoader(true);

  const limit = 30;
  const from = (currentPage - 1) * limit;
  const to = from + limit - 1;
  let newPins = [];

  try {
    const res = await sb.from('public_pins').select('*').order('created_at', { ascending: false }).range(from, to);
    if (res.data && res.data.length) {
      newPins = res.data.map(p => ({ id: p.id, title: p.title, tag: p.tag, url: p.image_url }));
      if (!append) localStorage.setItem('pinaura_home_cache', JSON.stringify(newPins));
    }
  } catch (e) {}

  if (!newPins.length && !append) {
    try {
      const fallback = await fetch('pins.json?t=' + Date.now());
      newPins = await fallback.json();
    } catch (e) {}
  }

  if (!newPins.length) {
    newPins = await fetchInfiniteDiscovery(currentPage);
  }

  if (newPins.length) {
    render(newPins, append || renderedUrls.size > 0);
    currentPage++;
  } else {
    hasMore = false;
  }

  isLoadingMore = false;
  toggleLoader(false);
}

async function filterCreator() {
  feedMode = 'none';
  document.getElementById('boards-bar').style.display = 'none';
  showSkeletons(12);
  const res = await sb.from('public_pins').select('*').eq('source', 'createur').order('created_at', { ascending: false });
  render((res.data || []).map(p => ({ id: p.id, title: p.title, tag: p.tag, url: p.image_url })), false);
}
async function searchLive(query, append = false) {
  document.getElementById('boards-bar').style.display = 'none';
  if (!query.trim()) return loadHome(false);

  if (!append) {
    feedMode = 'search';
    currentQuery = query;
    currentPage = 1;
    hasMore = true;
    renderedUrls.clear();
    document.getElementById('search').value = query;
    showSkeletons(12);
  }
  isLoadingMore = true;
  if (append) toggleLoader(true);

  const pApi = "https://" + "pixa" + "bay" + ".com/api/?key=";
  const wApi = "https://" + "commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=filetype:bitmap+";
  const offset = (currentPage - 1) * 12;

  const settled = await Promise.allSettled([
    fetch(pApi + PIXABAY_KEY + '&q=' + encodeURIComponent(query) + '&image_type=all&lang=fr&per_page=24&page=' + currentPage).then(r => r.json()),
    fetch(wApi + encodeURIComponent(query) + '&gsrnamespace=6&gsrlimit=12&gsroffset=' + offset + '&prop=imageinfo&iiprop=url&iiurlwidth=600&format=json&origin=*').then(r => r.json())
  ]);

  let results = [];
  if (settled[0].status === 'fulfilled' && settled[0].value.hits) {
    settled[0].value.hits.forEach(p => results.push({ title: (p.tags?.split(',')[0] || query).trim(), tag: query, url: p.webformatURL }));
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

async function checkAdminTrigger(val) {
  if (val.trim().toLowerCase() === "admin/honneurdorlose") {
    document.getElementById('search').value = "";
    const code = prompt("Code secret Administrateur :");
    if (!code) return true;
    if (code.trim() === "honneurdorlose109212109210") {
      isAdmin = true; sessionStorage.setItem('pinaura_admin', 'true');
      document.getElementById('admin-banner').style.display = 'flex'; loadHome(false);
    } else alert("Code incorrect.");
    return true;
  }
  return false;
}

function exitAdmin() { isAdmin = false; sessionStorage.removeItem('pinaura_admin'); document.getElementById('admin-banner').style.display = 'none'; loadHome(false); }
async function adminDelete(e, id) { e.stopPropagation(); if (!confirm("Supprimer cette image ?")) return; await sb.from('public_pins').delete().eq('id', id); e.target.closest('.pin').remove(); }

function openModal(url, title, tag) {
  currentPin = { url, title, tag }; addToLocalList('pinaura_history', currentPin);
  document.getElementById('modal-img').src = url; document.getElementById('modal-title').textContent = title;
  document.getElementById('modal').classList.add('open');
}

async function downloadDirect() {
  const btn = document.getElementById('modal-dl'); btn.textContent = "Téléchargement..."; addToLocalList('pinaura_downloads', currentPin);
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
  if (!append) renderedUrls.clear();
  const unique = (pins || []).filter(p => p.url && !renderedUrls.has(p.url) && renderedUrls.add(p.url));

  if (!unique.length && !append) {
    grid.innerHTML = '<p style="padding:20px">Aucune image ici pour le moment.</p>';
    return;
  }
  const html = unique.map(p => {
    const t = (p.title || 'Inspiration').replace(/'/g, "\\'"), g = (p.tag || 'pinaura').replace(/'/g, "\\'");
    const del = ((isAdmin || p.isMine) && p.id) ? '<button class="pin-del" onclick="adminDelete(event,\'' + p.id + '\')">🗑️ Supprimer</button>' : '';
    return '<div class="pin" onclick="openModal(\'' + p.url + '\',\'' + t + '\',\'' + g + '\')">' + del + '<button class="pin-save" onclick="quickSave(event,\'' + p.url + '\',\'' + t + '\',\'' + g + '\')">❤️ Enregistrer</button><div class="pin-img-wrap"><img src="' + p.url + '" alt="' + t + '" loading="lazy" onerror="this.closest(\'.pin\').remove()"><div class="pin-overlay"></div></div><div class="pin-info"><span class="pin-title">' + p.title + '</span><span class="pin-tag">#' + p.tag + '</span></div></div>';
  }).join('');

  if (append) grid.insertAdjacentHTML('beforeend', html);
  else grid.innerHTML = html;
}

// --- DÉTECTEUR DE DÉFILEMENT EN BAS DE PAGE ---
window.addEventListener('scroll', () => {
  if (isLoadingMore || !hasMore) return;
  if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 600) {
    if (feedMode === 'home') loadHome(true);
    else if (feedMode === 'search') searchLive(currentQuery, true);
  }
});

document.getElementById('search').addEventListener('keydown', async e => { if (e.key === 'Enter') { if (await checkAdminTrigger(e.target.value)) return; searchLive(e.target.value, false); } });
loadHome(false);

