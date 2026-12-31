// ===== CONFIG - METS TES NOUVELLES CLÉS ICI =====
const PIXABAY_KEY = "59438551-69e62e067e14b6dd5307c132d";
const SUPA_URL = "https://" + "dwqbruxnlllxfvgqopjt.supabase.co";
const SUPA_KEY = "sb_publishable_uw446u5tD3d9HbbaFDEB-w_iiU5NMdc";
const sb = window.supabase.createClient(SUPA_URL, SUPA_KEY);

let currentUser = null;
let userBoards = [];
let currentPin = null;
let allPins = []; // <-- GARDE TOUTES LES IMAGES, NE LES EFFACE PLUS
let isAdmin = false; // <-- L'admin ne doit plus être dans le code, on le gère dans Supabase

sb.auth.onAuthStateChange(async (_event, session) => {
  currentUser = session ? session.user : null;
  document.getElementById('btn-auth').textContent = currentUser ? "Déconnexion" : "Connexion";
  document.getElementById('btn-favs').style.display = currentUser ? "inline-block" : "none";
  document.getElementById('btn-create').style.display = currentUser ? "inline-block" : "none";
  if (currentUser) await loadBoards();
});

function openAuth() {
  if (currentUser) { sb.auth.signOut(); loadHome(); return; }
  document.getElementById('auth-modal').classList.add('open');
}

async function handleAuth(mode) {
  const email = document.getElementById('auth-email').value.trim();
  const password = document.getElementById('auth-pass').value;
  if (!email || password.length < 6) return alert("Veuillez entrer un e-mail valide et un mot de passe de 6 caractères minimum.");
  const res = mode === 'login'
    ? await sb.auth.signInWithPassword({ email, password })
    : await sb.auth.signUp({ email, password });
  if (res.error) return alert("Erreur : " + res.error.message);
  document.getElementById('auth-modal').classList.remove('open');
}

async function loadBoards() {
  let res = await sb.from('boards').select('*').order('created_at');
  let data = res.data || [];
  if (!data.length && currentUser) {
    const ins = await sb.from('boards').insert({ user_id: currentUser.id, name: 'Mes Favoris' }).select();
    data = ins.data || [];
  }
  userBoards = data;
  document.getElementById('board-select').innerHTML = userBoards.map(b => `<option value="${b.id}">${b.name}</option>`).join('');
}

async function createNewBoard() {
  const name = prompt("Nom du nouveau tableau :");
  if (!name || !name.trim()) return;
  await sb.from('boards').insert({ user_id: currentUser.id, name: name.trim() });
  await loadBoards();
  showFavorites();
}

async function showFavorites(boardId) {
  document.getElementById('boards-bar').style.display = 'flex';
  let html = `<button class="chip" onclick="createNewBoard()">+ Nouveau Tableau</button>`;
  html += `<button class="chip ${!boardId ? 'active' : ''}" onclick="showFavorites()">Tous mes favoris</button>`;
  userBoards.forEach(b => {
    html += `<button class="chip ${boardId === b.id ? 'active' : ''}" onclick="showFavorites('${b.id}')">${b.name}</button>`;
  });
  document.getElementById('boards-bar').innerHTML = html;

  let query = sb.from('saved_pins').select('*').order('created_at', { ascending: false });
  if (boardId) query = query.eq('board_id', boardId);
  const res = await query;
  // Favoris = nouvelle liste, on remplace
  render((res.data || []).map(p => ({ title: p.title, tag: p.tag, url: p.image_url })), false);
}

async function quickSave(e, url, title, tag) {
  e.stopPropagation();
  if (!currentUser) return openAuth();
  const firstBoard = userBoards.length ? userBoards[0].id : null;
  await sb.from('saved_pins').insert({ user_id: currentUser.id, board_id: firstBoard, title, tag, image_url: url });
  e.target.textContent = "Enregistré ✓";
  setTimeout(() => e.target.textContent = "❤️ Enregistrer", 1500);
}

async function saveCurrentPin() {
  if (!currentUser) { document.getElementById('modal').classList.remove('open'); return openAuth(); }
  await sb.from('saved_pins').insert({
    user_id: currentUser.id,
    board_id: document.getElementById('board-select').value,
    title: currentPin.title,
    tag: currentPin.tag,
    image_url: currentPin.url
  });
  alert("Image enregistrée dans votre tableau !");
}

async function openCreator() {
  if (!currentUser) return openAuth();
  document.getElementById('boards-bar').style.display = 'flex';
  document.getElementById('boards-bar').innerHTML = `
    <span style="font-weight:700; padding:6px 10px; font-size:14px;">🎨 Mon Espace Créateur (${currentUser.email})</span>
    <button class="btn btn-primary" onclick="openUploadForm()">+ Publier un dessin</button>
  `;
  document.getElementById('grid').innerHTML = '<p style="padding:20px">Chargement de vos créations...</p>';
  const res = await sb.from('public_pins').select('*').eq('author_email', currentUser.email).order('created_at', { ascending: false });
  const myPins = res.data || [];
  if (!myPins.length) {
    document.getElementById('grid').innerHTML = '<p style="padding:20px">Vous n\'avez pas encore publié de dessin. Cliquez sur <strong>+ Publier un dessin</strong> ci-dessus pour commencer !</p>';
    return;
  }
  render(myPins.map(p => ({ id: p.id, title: p.title, tag: p.tag, url: p.image_url, isMine: true })), false);
}

function openUploadForm() {
  document.getElementById('draw-status').textContent = "";
  document.getElementById('creator-modal').classList.add('open');
}

async function uploadDrawing() {
  const fileInput = document.getElementById('draw-file');
  const file = fileInput.files[0];
  const title = document.getElementById('draw-title').value.trim();
  const tag = document.getElementById('draw-tag').value;
  const status = document.getElementById('draw-status');
  const btn = document.getElementById('btn-upload');

  if (!file || !title) { status.textContent = "Veuillez choisir une image et écrire un titre."; return; }
  btn.disabled = true;
  status.textContent = "Analyse de sécurité par IA en cours...";

  try {
    if (window.nsfwjs) {
      const nsfwModel = await window.nsfwjs.load();
      const img = document.createElement('img');
      img.src = URL.createObjectURL(file);
      await new Promise(r => img.onload = r);
      const predictions = await nsfwModel.classify(img);
      const unsafe = predictions.find(p => (p.className === 'Porn' || p.className === 'Hentai' || p.className === 'Sexy') && p.probability > 0.45);
      if (unsafe) {
        status.textContent = "❌ Publication refusée : contenu sexuel ou inapproprié détecté.";
        btn.disabled = false;
        return;
      }
    }

    status.textContent = "Envoi du dessin sur PinAura...";
    const fileName = Date.now() + "-" + file.name.replace(/[^a-zA-Z0-9.]/g, '');
    const up = await sb.storage.from('dessins').upload(fileName, file);
    if (up.error) throw up.error;

    const pub = sb.storage.from('dessins').getPublicUrl(fileName);
    await sb.from('public_pins').insert({
      title, tag, image_url: pub.data.publicUrl, source: 'createur', author_email: currentUser.email
    });

    document.getElementById('creator-modal').classList.remove('open');
    alert("Votre dessin est publié !");
    openCreator();
  } catch (err) {
    status.textContent = "Erreur : " + err.message;
  }
  btn.disabled = false;
}

async function loadHome() {
  document.getElementById('boards-bar').style.display = 'none';
  document.getElementById('grid').innerHTML = '<p style="padding:20px">Chargement des inspirations...</p>';
  try {
    const res = await sb.from('public_pins').select('*').order('created_at', { ascending: false }).limit(250);
    if (res.data && res.data.length) {
      render(res.data.map(p => ({ id: p.id, title: p.title, tag: p.tag, url: p.image_url })), false);
      return;
    }
  } catch (e) {}
  try {
    const fallback = await fetch('pins.json?t=' + Date.now());
    render(await fallback.json(), false);
  } catch (e) {
    document.getElementById('grid').innerHTML = '<p style="padding:20px">Impossible de charger les images.</p>';
  }
}

async function filterCreator() {
  document.getElementById('boards-bar').style.display = 'none';
  document.getElementById('grid').innerHTML = '<p style="padding:20px">Chargement...</p>';
  const res = await sb.from('public_pins').select('*').eq('source', 'createur').order('created_at', { ascending: false });
  render((res.data || []).map(p => ({ id: p.id, title: p.title, tag: p.tag, url: p.image_url })), false);
}

async function searchLive(query) {
  document.getElementById('boards-bar').style.display = 'none';
  if (!query.trim()) return loadHome();
  document.getElementById('search').value = query;
  document.getElementById('grid').innerHTML = '<p style="padding:20px">Recherche sur Pixabay & Wikimedia...</p>';

  // CORRIGÉ : avant c'était https://https://pixabay.com
  const pBase = "https://pixabay.com/api/";
  const wBase = "https://commons.wikimedia.org/w/api.php";

  const settled = await Promise.allSettled([
    fetch(`${pBase}?key=${PIXABAY_KEY}&q=${encodeURIComponent(query)}&image_type=all&lang=fr&per_page=25`).then(r => r.json()),
    fetch(`${wBase}?action=query&generator=search&gsrsearch=filetype:bitmap+${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url&iiurlwidth=600&format=json&origin=*`).then(r => r.json())
  ]);

  let results = [];
  if (settled[0].status === 'fulfilled' && settled[0].value.hits) {
    settled[0].value.hits.forEach(p => {
      const firstTag = p.tags ? p.tags.split(',')[0].trim() : query;
      results.push({ title: firstTag, tag: query, url: p.webformatURL });
    });
  }
  if (settled[1].status === 'fulfilled' && settled[1].value.query?.pages) {
    Object.values(settled[1].value.pages).forEach(val => {
      const thumb = val.imageinfo?.[0]?.thumburl;
      if (thumb) {
        const clean = val.title.replace("File:", "").split(".")[0].slice(0, 35);
        results.push({ title: clean, tag: "wikimedia", url: thumb });
      }
    });
  }
  // Nouvelle recherche = on remplace
  render(results, false);
}

// Pour ajouter des images SANS effacer les anciennes (ton robot)
function ajouterImages(nouvellesImages) {
  render(nouvellesImages, true);
}

async function adminDelete(e, id) {
  e.stopPropagation();
  if (!confirm("Supprimer définitivement cette image ?")) return;
  await sb.from('public_pins').delete().eq('id', id);
  e.target.closest('.pin').remove();
}

function openModal(url, title, tag) {
  currentPin = { url, title, tag };
  document.getElementById('modal-img').src = url;
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal').classList.add('open');
}

async function downloadDirect() {
  const btn = document.getElementById('modal-dl');
  btn.textContent = "Téléchargement...";
  try {
    const res = await fetch(currentPin.url);
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = currentPin.title.toLowerCase().replace(/[^a-z0-9]/g, '-') + '.jpg';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch (e) { window.open(currentPin.url, '_blank'); }
  btn.textContent = "Télécharger";
}

// ===== C'EST ICI QUE LE BUG ÉTAIT CORRIGÉ =====
function render(pins, ajouter = false) {
  const grid = document.getElementById('grid');
  if (ajouter) {
    // On AJOUTE, on n'efface pas
    allPins = [...allPins, ...pins];
  } else {
    // Nouvelle page / nouvelle recherche, on remplace
    allPins = pins || [];
  }

  if (!allPins.length) { grid.innerHTML = '<p style="padding:20px">Aucune image trouvée.</p>'; return; }

  grid.innerHTML = allPins.map(p => {
    const safeTitle = (p.title || 'Inspiration').replace(/'/g, "\\'");
    const safeTag = (p.tag || 'pinaura').replace(/'/g, "\\'");
    const delBtn = ((isAdmin || p.isMine) && p.id) ? `<button class="pin-del" onclick="adminDelete(event, '${p.id}')">🗑️ Supprimer</button>` : '';
    return `
    <div class="pin" onclick="openModal('${p.url}', '${safeTitle}', '${safeTag}')">
      ${delBtn}
      <button class="pin-save" onclick="quickSave(event, '${p.url}', '${safeTitle}', '${safeTag}')">❤️ Enregistrer</button>
      <img src="${p.url}" alt="${safeTitle}" loading="lazy" onerror="this.src='https://picsum.photos/400/600'">
      <div class="pin-info">
        <span class="pin-title">${p.title}</span>
        <span class="pin-tag">#${p.tag}</span>
      </div>
    </div>`;
  }).join('');
}

document.getElementById('search').addEventListener('keydown', async (e) => {
  if (e.key === 'Enter') {
    searchLive(e.target.value);
  }
});

loadHome();
