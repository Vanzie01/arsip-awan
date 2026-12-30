// =====================================================================
// app.js - ArsipAwan v2.1
// Integrasi Supabase + CRUD Lengkap + Soft/Hard Delete + Backup & Recovery
// + Audit Log Kronologis (waktu_akses) + Dual Theme + Morph + Parallax
// + Vanta.js NET + Rough Notation + Lottie + XSS Sanitization + Toast
// =====================================================================
const cfg = window.ARSIPAWAN_CONFIG || {};
const isConfigured =
  cfg.SUPABASE_URL &&
  cfg.SUPABASE_ANON_KEY &&
  !cfg.SUPABASE_URL.includes("PROJECT_REF_ANDA") &&
  !cfg.SUPABASE_ANON_KEY.includes("TEMPEL_ANON_PUBLIC_KEY");

const supabaseClient =
  isConfigured && window.supabase
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
    : null;

const prefersReducedMotion =
  window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = {
  kategori: [],
  arsipAll: [],
  arsip: [],
  arsipTerhapus: [],
  riwayat: [],
  snapshots: [],
  storageCount: 0,
  schemaReady: true
};

let vantaEffect = null;
let roughAnnotation = null;
let currentUser = null;
let pendingConfirmAction = null;

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIMES = new Set(["application/pdf", "image/png", "image/jpeg"]);
const BUCKET_NAME = cfg.STORAGE_BUCKET || "arsip-dokumen";

// Sanitasi HTML untuk mencegah XSS saat merender data dari database/input
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isSafeHttpUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch (_) {
    return false;
  }
}

function canAdminAct() {
  return !supabaseClient || Boolean(currentUser);
}

function getActorLabel() {
  if (currentUser && currentUser.email) return currentUser.email;
  if (!supabaseClient) return "Pengelola";
  return "Pengunjung";
}

function formatDateTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

function showToast(message) {
  const container = document.getElementById("toastContainer");
  if (!container) return;
  const item = document.createElement("div");
  item.className = "toast-item";
  item.textContent = message;
  container.appendChild(item);
  setTimeout(() => {
    item.style.opacity = "0";
    item.style.transform = "translateY(8px)";
    item.style.transition = "opacity 0.25s ease, transform 0.25s ease";
    setTimeout(() => item.remove(), 260);
  }, 3200);
}

function setBackupMessage(text) {
  const el = document.getElementById("backupMessage");
  if (el) el.textContent = text || "";
}

// ==================== DATA SIMULASI MODE PRATINJAU LOKAL ====================
const DEMO_KATEGORI = [
  { id_kategori: 1, kode_kategori: "SK", nama_kategori: "Surat Keputusan", keterangan: "Penetapan resmi" },
  { id_kategori: 2, kode_kategori: "LAP", nama_kategori: "Laporan Kegiatan", keterangan: "Laporan evaluasi & audit" },
  { id_kategori: 3, kode_kategori: "MOU", nama_kategori: "Kontrak & MoU", keterangan: "Nota kesepahaman" },
  { id_kategori: 4, kode_kategori: "SOP", nama_kategori: "Panduan & SOP", keterangan: "Standar operasional prosedur" },
  { id_kategori: 5, kode_kategori: "NOT", nama_kategori: "Notulen Rapat", keterangan: "Catatan rapat resmi" }
];

const DEMO_ARSIP = [
  { id_dokumen: 1, id_kategori: 1, kode_arsip: "SK/001/IT/2026", judul_dokumen: "Pembentukan Tim Digitalisasi Arsip Berbasis Cloud", unit_pengirim: "Bagian Administrasi Umum", tahun: 2026, nama_file: "SK-2026-001_Pembentukan_Tim_Digitalisasi.pdf", file_url: "", ukuran_kb: 245, status: "Aktif", is_deleted: false, deleted_at: null, deleted_by: null },
  { id_dokumen: 4, id_kategori: 2, kode_arsip: "LAP/004/INFRA/2026", judul_dokumen: "Evaluasi Kinerja Infrastruktur Cloud Database dan Object Storage", unit_pengirim: "Divisi Infrastruktur TI", tahun: 2026, nama_file: "LAP-2026-004_Evaluasi_Infrastruktur_Cloud.pdf", file_url: "", ukuran_kb: 312, status: "Aktif", is_deleted: false, deleted_at: null, deleted_by: null },
  { id_dokumen: 7, id_kategori: 3, kode_arsip: "MOU/007/LEG/2026", judul_dokumen: "Kerja Sama Pengelolaan Cadangan Data dan Keamanan Arsip Digital", unit_pengirim: "Bagian Legal & Kerja Sama", tahun: 2026, nama_file: "MOU-2026-007_Kerjasama_Layanan_Data_Center.pdf", file_url: "", ukuran_kb: 280, status: "Terverifikasi", is_deleted: false, deleted_at: null, deleted_by: null },
  { id_dokumen: 11, id_kategori: 4, kode_arsip: "SOP/011/OPS/2026", judul_dokumen: "Prosedur Baku Backup Database PostgreSQL dan Pemulihan Data", unit_pengirim: "Divisi Operasional TI", tahun: 2026, nama_file: "SOP-2026-011_Prosedur_Backup_dan_Recovery.pdf", file_url: "", ukuran_kb: 264, status: "Aktif", is_deleted: false, deleted_at: null, deleted_by: null }
];

const DEMO_RIWAYAT = [
  { id_log: 1, id_dokumen: 1, kode_arsip_log: "SK/001/IT/2026", judul_dokumen_log: "Pembentukan Tim Digitalisasi Arsip Berbasis Cloud", nama_pengguna: "Pengelola", aksi: "unggah", catatan: "Dokumen awal tersimpan", waktu_akses: "2026-12-05T08:10:00Z" },
  { id_log: 2, id_dokumen: 11, kode_arsip_log: "SOP/011/OPS/2026", judul_dokumen_log: "Prosedur Baku Backup Database PostgreSQL dan Pemulihan Data", nama_pengguna: "Pengelola", aksi: "lihat", catatan: "Pratinjau SOP backup dan recovery", waktu_akses: "2026-12-07T09:30:00Z" }
];

let demoInitialized = false;
function ensureDemoInit() {
  if (demoInitialized) return;
  demoInitialized = true;
  state.kategori = DEMO_KATEGORI.map((k) => ({ ...k }));
  state.arsipAll = DEMO_ARSIP.map((a) => ({ ...a }));
  state.riwayat = DEMO_RIWAYAT.map((r) => ({ ...r }));
  state.snapshots = [];
  state.storageCount = 6;
  state.schemaReady = true;
  syncArsipPartitions();
}

function syncArsipPartitions() {
  state.arsip = state.arsipAll.filter((d) => !d.is_deleted);
  state.arsipTerhapus = state.arsipAll.filter((d) => Boolean(d.is_deleted));
}

// ==================== 1. VANTA.JS NET ====================
function initVantaHero(theme) {
  if (prefersReducedMotion || window.innerWidth < 640) {
    if (vantaEffect) { vantaEffect.destroy(); vantaEffect = null; }
    return;
  }
  const el = document.getElementById("heroVanta");
  if (!el || !window.VANTA || !window.VANTA.NET) return;

  if (vantaEffect) {
    try { vantaEffect.destroy(); } catch (_) {}
    vantaEffect = null;
  }
  try {
    const isDark = theme === "dark";
    vantaEffect = window.VANTA.NET({
      el,
      mouseControls: true,
      touchControls: false,
      gyroControls: false,
      minHeight: 120.0,
      minWidth: 200.0,
      scale: 1.0,
      scaleMobile: 1.0,
      color: 0xb81319,
      backgroundColor: isDark ? 0x15151a : 0xffffff,
      points: 8.0,
      maxDistance: 19.0,
      spacing: 18.0
    });
  } catch (_) {}
}

// ==================== 2. ROUGH NOTATION ====================
function initRoughNotation() {
  if (prefersReducedMotion || !window.RoughNotation) return;
  const target = document.getElementById("heroHighlight");
  if (!target) return;

  if (roughAnnotation) {
    try { roughAnnotation.remove(); } catch (_) {}
    roughAnnotation = null;
  }

  roughAnnotation = window.RoughNotation.annotate(target, {
    type: "underline",
    color: "#b81319",
    strokeWidth: 3,
    padding: 2,
    animationDuration: 700
  });

  if ("IntersectionObserver" in window) {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && roughAnnotation) {
            roughAnnotation.show();
            obs.disconnect();
          }
        });
      },
      { threshold: 0.4 }
    );
    obs.observe(target);
  } else {
    roughAnnotation.show();
  }
}

// ==================== 3. LOTTIE ====================
const CLOUD_LOTTIE_JSON = {
  v: "5.7.4",
  fr: 30,
  ip: 0,
  op: 90,
  w: 120,
  h: 120,
  nm: "CloudUploadPulse",
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0, ind: 1, ty: 4, nm: "OuterRing", sr: 1,
      ks: {
        o: { a: 1, k: [{ t: 0, s: [55] }, { t: 45, s: [20] }, { t: 90, s: [55] }] },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [60, 60, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 1, k: [{ t: 0, s: [92, 92, 100] }, { t: 45, s: [108, 108, 100] }, { t: 90, s: [92, 92, 100] }] }
      },
      shapes: [
        { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [88, 88] } },
        { ty: "st", c: { a: 0, k: [0.722, 0.075, 0.098, 1] }, o: { a: 0, k: 100 }, w: { a: 0, k: 4 } }
      ],
      ip: 0, op: 90, st: 0
    },
    {
      ddd: 0, ind: 2, ty: 4, nm: "UploadCore", sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: { a: 1, k: [{ t: 0, s: [60, 64, 0] }, { t: 45, s: [60, 54, 0] }, { t: 90, s: [60, 64, 0] }] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] }
      },
      shapes: [
        { ty: "rc", p: { a: 0, k: [0, 6] }, s: { a: 0, k: [12, 26] }, r: { a: 0, k: 4 } },
        { ty: "sr", sy: 2, pt: { a: 0, k: 3 }, p: { a: 0, k: [0, -10] }, r: { a: 0, k: 0 }, or: { a: 0, k: 16 }, os: { a: 0, k: 0 } },
        { ty: "fl", c: { a: 0, k: [0.722, 0.075, 0.098, 1] }, o: { a: 0, k: 100 } }
      ],
      ip: 0, op: 90, st: 0
    }
  ]
};

function initFeatureLottie() {
  const box = document.getElementById("lottieCloudFeature");
  if (!box) return;
  if (window.lottie && !prefersReducedMotion) {
    try {
      const anim = window.lottie.loadAnimation({
        container: box,
        renderer: "svg",
        loop: true,
        autoplay: true,
        animationData: CLOUD_LOTTIE_JSON
      });
      anim.setSpeed(0.55);
      return;
    } catch (_) {}
  }
  box.innerHTML =
    '<svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">' +
    '<circle cx="24" cy="24" r="21" stroke="#B81319" stroke-width="2.5" stroke-opacity="0.35"/>' +
    '<path d="M24 31V17M24 17L18 23M24 17L30 23" stroke="#B81319" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
    "</svg>";
}

// ==================== 4. DUAL THEME ====================
function applyTheme(theme, notify = false) {
  document.documentElement.setAttribute("data-theme", theme);
  try { localStorage.setItem("arsipawan_theme", theme); } catch (_) {}
  const txt = document.getElementById("themeModeText");
  if (txt) txt.textContent = theme === "dark" ? "Mode Gelap" : "Mode Terang";
  initVantaHero(theme);
  if (notify) showToast(theme === "dark" ? "Beralih ke Mode Gelap" : "Beralih ke Mode Terang");
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(cur === "dark" ? "light" : "dark", true);
}

(function initTheme() {
  let saved = "dark";
  try {
    const ls = localStorage.getItem("arsipawan_theme");
    if (ls === "light" || ls === "dark") saved = ls;
  } catch (_) {}
  document.documentElement.setAttribute("data-theme", saved);
  const txt = document.getElementById("themeModeText");
  if (txt) txt.textContent = saved === "dark" ? "Mode Gelap" : "Mode Terang";

  const dBtn = document.getElementById("themeToggleDesktop");
  const mBtn = document.getElementById("themeToggleMobile");
  if (dBtn) dBtn.addEventListener("click", toggleTheme);
  if (mBtn) mBtn.addEventListener("click", toggleTheme);
})();

// ==================== 5. MORPHING NAVIGATION PILL & VIEW SWITCH ====================
function moveMorphPill(activeBtn) {
  const pill = document.getElementById("navMorphPill");
  if (!pill || !activeBtn) return;
  pill.style.height = activeBtn.offsetHeight + "px";
  pill.style.transform = `translateY(${activeBtn.offsetTop}px)`;
}

function switchView(target) {
  const btns = document.querySelectorAll(".nav-btn");
  let activeBtn = null;
  btns.forEach((b) => {
    const match = b.dataset.view === target;
    b.classList.toggle("active", match);
    if (match) activeBtn = b;
  });
  moveMorphPill(activeBtn);

  document.querySelectorAll("section.panel").forEach((p) => {
    p.classList.add("hidden");
    p.classList.remove("view-active");
  });
  const panel = document.getElementById("view-" + target);
  if (panel) {
    panel.classList.remove("hidden");
    void panel.offsetWidth;
    panel.classList.add("view-active");
  }

  const meta = {
    arsip: [
      'Repositori <span id="heroHighlight">Arsip Dokumen</span>',
      "Kelola surat resmi dan dokumen terindeks dengan penyimpanan objek cloud yang cepat dan terstruktur."
    ],
    unggah: [
      'Unggah <span id="heroHighlight">Dokumen Baru</span>',
      "Unggah berkas PDF atau gambar, lalu lengkapi detail dokumen agar tersimpan rapi."
    ],
    riwayat: [
      'Log <span id="heroHighlight">Riwayat Akses</span>',
      "Pantau catatan aktivitas berdasarkan urutan waktu akses terbaru."
    ],
    backup: [
      'Backup &amp; <span id="heroHighlight">Recovery Cloud</span>',
      "Simpan salinan cadangan data dan pulihkan dokumen yang pernah dihapus."
    ]
  };
  if (meta[target]) {
    document.getElementById("pageTitle").innerHTML = meta[target][0];
    document.getElementById("pageDesc").textContent = meta[target][1];
    initRoughNotation();
  }
  closeMobileDrawer();
}

// ==================== 6. PARALLAX SCROLLING ENGINE ====================
(function initParallax() {
  if (prefersReducedMotion) return;
  const layers = document.querySelectorAll(".parallax-layer[data-speed]");
  const hero = document.querySelector(".hero-header[data-parallax]");
  let ticking = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      const y = window.scrollY || window.pageYOffset || 0;
      layers.forEach((el) => {
        const sp = parseFloat(el.dataset.speed || "0.18");
        el.style.transform = `translate3d(0, ${Math.round(-y * sp)}px, 0)`;
      });
      if (hero && window.innerWidth > 1024) {
        const offset = Math.min(y * 0.04, 14);
        hero.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
      } else if (hero) {
        hero.style.transform = "none";
      }
      ticking = false;
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
})();

// ==================== 7. MOBILE RESPONSIVE DRAWER & ESC KEY ====================
const sidebarEl = document.getElementById("sidebar");
const overlayEl = document.getElementById("sidebarOverlay");
const btnMobileMenu = document.getElementById("btnMobileMenu");
const btnCloseSidebar = document.getElementById("btnCloseSidebar");

function openMobileDrawer() {
  sidebarEl.classList.add("open");
  overlayEl.classList.remove("hidden");
  document.body.classList.add("drawer-open");
  if (btnMobileMenu) btnMobileMenu.setAttribute("aria-expanded", "true");
  setTimeout(() => moveMorphPill(document.querySelector(".nav-btn.active")), 60);
}
function closeMobileDrawer() {
  sidebarEl.classList.remove("open");
  overlayEl.classList.add("hidden");
  document.body.classList.remove("drawer-open");
  if (btnMobileMenu) btnMobileMenu.setAttribute("aria-expanded", "false");
}

if (btnMobileMenu) btnMobileMenu.addEventListener("click", openMobileDrawer);
if (btnCloseSidebar) btnCloseSidebar.addEventListener("click", closeMobileDrawer);
if (overlayEl) overlayEl.addEventListener("click", closeMobileDrawer);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeMobileDrawer();
    const modal = document.getElementById("previewModal");
    if (modal && !modal.classList.contains("hidden")) {
      modal.classList.add("hidden");
      document.getElementById("previewFrame").src = "";
    }
    closeLoginModal();
    closeEditModal();
    closeConfirmModal();
  }
});

// ==================== 8. SUPABASE DATA & STORAGE INTEGRATION ====================
function setStatusBadge(mode, text) {
  const el = document.getElementById("cloudStatusBadge");
  el.className = "status-pill " + (mode === "ok" ? "status-ok" : "status-demo");
  el.textContent = text;
}

function getKategoriName(idKat) {
  const found = state.kategori.find((k) => Number(k.id_kategori) === Number(idKat));
  return found ? `${found.kode_kategori} - ${found.nama_kategori}` : "-";
}

function getDocById(idDokumen) {
  return state.arsipAll.find((d) => Number(d.id_dokumen) === Number(idDokumen)) || null;
}

function renderAllViews() {
  populateKategoriSelects();
  renderStats();
  renderArsipTable();
  renderRiwayatTable();
  renderTrashTable();
  renderSnapshotTable();
  const schemaNotice = document.getElementById("backupSchemaNotice");
  if (schemaNotice) {
    schemaNotice.classList.toggle("hidden", state.schemaReady || !supabaseClient);
  }
}

async function loadAllData(manual = false) {
  if (!supabaseClient) {
    ensureDemoInit();
    setStatusBadge("ok", "Aktif");
    renderAllViews();
    if (manual) showToast("Data berhasil dimuat ulang");
    return;
  }

  try {
    const [katRes, arsRes, logRes, stoRes] = await Promise.all([
      supabaseClient.from("kategori_dokumen").select("*").order("id_kategori"),
      supabaseClient.from("arsip_dokumen").select("*").order("id_dokumen", { ascending: false }),
      supabaseClient
        .from("riwayat_akses")
        .select("*, arsip_dokumen(kode_arsip, judul_dokumen)")
        .order("waktu_akses", { ascending: false })
        .order("id_log", { ascending: false }),
      supabaseClient.storage.from(BUCKET_NAME).list("", { limit: 100 })
    ]);

    if (katRes.error) throw katRes.error;
    if (arsRes.error) throw arsRes.error;
    if (logRes.error) throw logRes.error;

    state.kategori = katRes.data || [];
    state.arsipAll = arsRes.data || [];
    state.riwayat = logRes.data || [];
    state.storageCount = (stoRes.data || []).filter((f) => f.name && !f.name.startsWith(".")).length;
    syncArsipPartitions();

    // Cek ketersediaan kolom is_deleted & tabel backup_snapshots (graceful fallback)
    const hasIsDeletedCol =
      state.arsipAll.length === 0 ||
      Object.prototype.hasOwnProperty.call(state.arsipAll[0], "is_deleted");
    state.schemaReady = hasIsDeletedCol;

    if (currentUser) {
      const snapRes = await supabaseClient
        .from("backup_snapshots")
        .select("id_backup, nama_backup, catatan, dibuat_oleh, jumlah_kategori, jumlah_arsip, jumlah_riwayat, created_at")
        .order("created_at", { ascending: false });

      if (snapRes.error) {
        state.snapshots = [];
        state.schemaReady = false;
      } else {
        state.snapshots = snapRes.data || [];
      }
    } else {
      state.snapshots = [];
    }

    setStatusBadge("ok", "Terhubung");
    renderAllViews();
    if (manual) showToast("Data berhasil diperbarui");
  } catch (err) {
    console.error(err);
    setStatusBadge("demo", "Gangguan Layanan");
    document.getElementById("arsipTableBody").innerHTML =
      `<tr><td colspan="6" class="empty-cell">Data belum dapat dimuat saat ini. Silakan coba lagi beberapa saat lagi.</td></tr>`;
    showToast("Data belum dapat dimuat saat ini");
  }
}

function populateKategoriSelects() {
  const filterSel = document.getElementById("filterKategori");
  const formSel = document.getElementById("inKategori");
  const editSel = document.getElementById("editKategori");
  const prevFilter = filterSel.value;
  const prevEdit = editSel ? editSel.value : "";

  filterSel.innerHTML = '<option value="">Semua Kategori</option>';
  formSel.innerHTML = "";
  if (editSel) editSel.innerHTML = "";

  state.kategori.forEach((k) => {
    const idVal = Number(k.id_kategori);
    const label = escapeHtml(k.nama_kategori);
    const fullLabel = `${escapeHtml(k.kode_kategori)} - ${label}`;
    filterSel.insertAdjacentHTML("beforeend", `<option value="${idVal}">${label}</option>`);
    formSel.insertAdjacentHTML("beforeend", `<option value="${idVal}">${fullLabel}</option>`);
    if (editSel) editSel.insertAdjacentHTML("beforeend", `<option value="${idVal}">${fullLabel}</option>`);
  });

  filterSel.value = prevFilter;
  if (editSel && prevEdit) editSel.value = prevEdit;
}

function renderStats() {
  document.getElementById("statDocs").textContent = state.arsip.length;
  document.getElementById("statCats").textContent = state.kategori.length;
  document.getElementById("statFiles").textContent = state.storageCount;
  document.getElementById("statTotalRec").textContent =
    state.kategori.length + state.arsipAll.length + state.riwayat.length + state.snapshots.length;
}

function getStatusBadgeClass(status) {
  if (status === "Arsip") return "badge-arsip";
  if (status === "Terverifikasi") return "badge-terverifikasi";
  if (status === "Terhapus") return "badge-terhapus";
  return "badge-aktif";
}

function renderArsipTable() {
  const q = document.getElementById("searchInput").value.trim().toLowerCase();
  const kat = document.getElementById("filterKategori").value;
  const thn = document.getElementById("filterTahun").value;

  const filtered = state.arsip.filter((d) => {
    const matchQ =
      !q ||
      (d.kode_arsip || "").toLowerCase().includes(q) ||
      (d.judul_dokumen || "").toLowerCase().includes(q) ||
      (d.unit_pengirim || "").toLowerCase().includes(q);
    const matchKat = !kat || String(d.id_kategori) === kat;
    const matchThn = !thn || String(d.tahun) === thn;
    return matchQ && matchKat && matchThn;
  });

  const tbody = document.getElementById("arsipTableBody");
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Tidak ada dokumen aktif yang cocok dengan pencarian atau filter.</td></tr>';
    return;
  }

  const isAdmin = canAdminAct();
  tbody.innerHTML = filtered
    .map((d) => {
      const hasUrl = d.file_url && isSafeHttpUrl(d.file_url);
      const safeUrl = hasUrl ? escapeHtml(d.file_url) : "";
      const statusCls = getStatusBadgeClass(d.status);
      const docId = Number(d.id_dokumen);

      const fileBtns = hasUrl
        ? `<button class="btn-sm btn-view" type="button" onclick="openPreview(${docId})">Preview</button>
           <a class="btn-sm btn-dl" href="${safeUrl}" target="_blank" rel="noopener" onclick="logDocDownload(${docId})">Unduh</a>`
        : (!isAdmin ? `<span class="doc-unit">Berkas belum tersedia</span>` : "");

      const adminBtns = isAdmin
        ? `<button class="btn-sm btn-edit" type="button" onclick="openEditModal(${docId})">Edit</button>
           <button class="btn-sm btn-danger" type="button" onclick="openSoftDeleteModal(${docId})">Hapus</button>`
        : "";

      return `
        <tr>
          <td><span class="doc-code">${escapeHtml(d.kode_arsip)}</span></td>
          <td>
            <div class="doc-title">${escapeHtml(d.judul_dokumen)}</div>
            <div class="doc-unit">${escapeHtml(d.unit_pengirim)} | ${escapeHtml(d.nama_file)} (${Number(d.ukuran_kb) || 0} KB)</div>
          </td>
          <td><span class="badge badge-cat">${escapeHtml(getKategoriName(d.id_kategori))}</span></td>
          <td>${Number(d.tahun) || "-"}</td>
          <td><span class="badge ${statusCls}">${escapeHtml(d.status)}</span></td>
          <td>
            <div class="action-group">
              ${fileBtns}
              ${adminBtns}
            </div>
          </td>
        </tr>`;
    })
    .join("");
}

function renderRiwayatTable() {
  const tbody = document.getElementById("riwayatTableBody");
  const qEl = document.getElementById("riwayatSearchInput");
  const aksiEl = document.getElementById("filterAksi");
  const sortEl = document.getElementById("sortRiwayat");

  const q = qEl ? qEl.value.trim().toLowerCase() : "";
  const aksiFilter = aksiEl ? aksiEl.value : "";
  const sortOrder = sortEl ? sortEl.value : "waktu_desc";

  // Filter
  const filtered = state.riwayat.filter((r) => {
    const docKode = (r.arsip_dokumen && r.arsip_dokumen.kode_arsip) || r.kode_arsip_log || "";
    const docJudul = (r.arsip_dokumen && r.arsip_dokumen.judul_dokumen) || r.judul_dokumen_log || "";
    const matchAksi = !aksiFilter || r.aksi === aksiFilter;
    const matchQ =
      !q ||
      docKode.toLowerCase().includes(q) ||
      docJudul.toLowerCase().includes(q) ||
      (r.nama_pengguna || "").toLowerCase().includes(q) ||
      (r.catatan || "").toLowerCase().includes(q);
    return matchAksi && matchQ;
  });

  // URUTKAN STRICT BERDASARKAN waktu_akses (id_log hanya tie-breaker!)
  filtered.sort((a, b) => {
    const tA = a.waktu_akses ? new Date(a.waktu_akses).getTime() : 0;
    const tB = b.waktu_akses ? new Date(b.waktu_akses).getTime() : 0;
    if (tA !== tB) return sortOrder === "waktu_asc" ? tA - tB : tB - tA;
    return sortOrder === "waktu_asc"
      ? Number(a.id_log) - Number(b.id_log)
      : Number(b.id_log) - Number(a.id_log);
  });

  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Tidak ada data log riwayat akses yang cocok.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map((r) => {
      const kode = (r.arsip_dokumen && r.arsip_dokumen.kode_arsip) || r.kode_arsip_log || "";
      const judul = (r.arsip_dokumen && r.arsip_dokumen.judul_dokumen) || r.judul_dokumen_log || "";
      const docInfo = kode || judul
        ? `<span class="doc-code">${escapeHtml(kode || "-")}</span><div class="doc-unit">${escapeHtml(judul || "-")}</div>`
        : (r.id_dokumen ? `ID Dokumen #${Number(r.id_dokumen)}` : `<span class="doc-unit">Aktivitas Cadangan / Pemulihan</span>`);

      const aksiKey = String(r.aksi || "").replace(/[^a-z_]/gi, "");
      const aksiLabelMap = {
        unggah: "Unggah",
        lihat: "Lihat",
        unduh: "Unduh",
        perbarui: "Perbarui",
        hapus: "Hapus",
        backup: "Cadangkan",
        pulihkan: "Pulihkan",
        hapus_permanen: "Hapus Permanen"
      };
      const aksiLabel = aksiLabelMap[r.aksi] || String(r.aksi || "-").replace(/_/g, " ");
      const waktu = formatDateTime(r.waktu_akses);

      return `
        <tr>
          <td>#${Number(r.id_log)}</td>
          <td>${docInfo}</td>
          <td>${escapeHtml(r.nama_pengguna)}</td>
          <td><span class="badge badge-aksi badge-aksi-${escapeHtml(aksiKey)}">${escapeHtml(aksiLabel)}</span></td>
          <td>${escapeHtml(r.catatan || "-")}</td>
          <td>${escapeHtml(waktu)}</td>
        </tr>`;
    })
    .join("");
}

function renderTrashTable() {
  const tbody = document.getElementById("trashTableBody");
  const badge = document.getElementById("trashCountBadge");
  if (!tbody) return;
  if (badge) badge.textContent = `${state.arsipTerhapus.length} dokumen`;

  if (!state.arsipTerhapus.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">Tempat sampah kosong. Tidak ada dokumen yang menunggu pemulihan.</td></tr>';
    return;
  }

  tbody.innerHTML = state.arsipTerhapus
    .map((d) => {
      const docId = Number(d.id_dokumen);
      return `
        <tr>
          <td><span class="doc-code">${escapeHtml(d.kode_arsip)}</span></td>
          <td>
            <div class="doc-title">${escapeHtml(d.judul_dokumen)}</div>
            <div class="doc-unit">${escapeHtml(d.nama_file)} (${Number(d.ukuran_kb) || 0} KB)</div>
          </td>
          <td>${escapeHtml(d.deleted_by || "-")}</td>
          <td>${escapeHtml(formatDateTime(d.deleted_at))}</td>
          <td>
            <div class="action-group">
              <button class="btn-sm btn-restore" type="button" onclick="restoreDoc(${docId})">Pulihkan</button>
              <button class="btn-sm btn-danger" type="button" onclick="openHardDeleteModal(${docId})">Hapus Permanen</button>
            </div>
          </td>
        </tr>`;
    })
    .join("");
}

function renderSnapshotTable() {
  const tbody = document.getElementById("snapshotTableBody");
  const badge = document.getElementById("snapshotCountBadge");
  if (!tbody) return;
  if (badge) badge.textContent = `${state.snapshots.length} cadangan`;

  if (!state.snapshots.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">Belum ada cadangan data tersimpan.</td></tr>';
    return;
  }

  tbody.innerHTML = state.snapshots
    .map((s) => {
      const id = Number(s.id_backup);
      return `
        <tr>
          <td>
            <div class="doc-title">${escapeHtml(s.nama_backup)}</div>
            <div class="doc-unit">${escapeHtml(s.catatan || "Salinan cadangan data")}</div>
          </td>
          <td>
            <span class="badge badge-cat">${Number(s.jumlah_arsip) || 0} arsip</span>
            <span class="doc-unit">${Number(s.jumlah_kategori) || 0} kat &bull; ${Number(s.jumlah_riwayat) || 0} log</span>
          </td>
          <td>${escapeHtml(s.dibuat_oleh || "-")}</td>
          <td>${escapeHtml(formatDateTime(s.created_at))}</td>
          <td>
            <div class="action-group">
              <button class="btn-sm btn-restore" type="button" onclick="confirmRestoreSnapshot(${id})">Pulihkan</button>
              <button class="btn-sm btn-view" type="button" onclick="downloadSnapshotById(${id})">Unduh</button>
              <button class="btn-sm btn-danger" type="button" onclick="confirmDeleteSnapshot(${id})">Hapus</button>
            </div>
          </td>
        </tr>`;
    })
    .join("");
}

// ==================== 9. AUDIT LOG HELPER ====================
async function logAccess({ idDokumen = null, kodeArsip = null, judulDokumen = null, aksi, catatan }) {
  const actor = getActorLabel();
  const doc = idDokumen ? getDocById(idDokumen) : null;
  const kodeSnap = kodeArsip || (doc ? doc.kode_arsip : null);
  const judulSnap = judulDokumen || (doc ? doc.judul_dokumen : null);

  if (!supabaseClient) {
    const nextId = state.riwayat.reduce((m, r) => Math.max(m, Number(r.id_log) || 0), 0) + 1;
    state.riwayat.push({
      id_log: nextId,
      id_dokumen: idDokumen,
      kode_arsip_log: kodeSnap,
      judul_dokumen_log: judulSnap,
      nama_pengguna: actor,
      aksi,
      catatan,
      waktu_akses: new Date().toISOString()
    });
    return;
  }

  const fullPayload = {
    id_dokumen: idDokumen,
    kode_arsip_log: kodeSnap,
    judul_dokumen_log: judulSnap,
    nama_pengguna: actor,
    aksi,
    catatan
  };

  const { error } = await supabaseClient.from("riwayat_akses").insert(fullPayload);
  if (error) {
    // Fallback jika migrasi 07_crud_backup_recovery.sql belum dijalankan
    if (idDokumen && ["unggah", "lihat", "unduh", "perbarui"].includes(aksi)) {
      await supabaseClient.from("riwayat_akses").insert({
        id_dokumen: idDokumen,
        nama_pengguna: actor,
        aksi,
        catatan
      });
    } else {
      console.warn("Log insert gagal:", error.message);
    }
  }
}

window.logDocDownload = async function (idDokumen) {
  await logAccess({ idDokumen, aksi: "unduh", catatan: "Mengunduh berkas dokumen" });
  setTimeout(() => loadAllData(false), 600);
};

window.openPreview = async function (idDokumen) {
  const doc = getDocById(idDokumen);
  if (!doc || !doc.file_url || !isSafeHttpUrl(doc.file_url)) return;
  document.getElementById("modalTitle").textContent = doc.judul_dokumen;
  document.getElementById("modalSub").textContent = `${doc.kode_arsip} | ${doc.nama_file}`;
  document.getElementById("modalOpenNew").href = doc.file_url;
  document.getElementById("previewFrame").src = doc.file_url;
  document.getElementById("previewModal").classList.remove("hidden");
  await logAccess({ idDokumen, aksi: "lihat", catatan: "Membuka pratinjau dokumen" });
  loadAllData(false);
};

document.getElementById("btnCloseModal").addEventListener("click", () => {
  document.getElementById("previewModal").classList.add("hidden");
  document.getElementById("previewFrame").src = "";
});

// ==================== 10. CREATE (UPLOAD DOKUMEN BARU + ROLLBACK) ====================
document.getElementById("uploadForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = document.getElementById("uploadMessage");

  if (!canAdminAct()) {
    msg.textContent = "Silakan masuk sebagai pengelola terlebih dahulu.";
    openLoginModal();
    return;
  }

  const file = document.getElementById("inFile").files[0];
  if (!file) return;

  if (!ALLOWED_MIMES.has(file.type)) {
    msg.textContent = "Format ditolak. Hanya berkas PDF, PNG, atau JPG yang diizinkan.";
    showToast("Tipe berkas tidak diizinkan");
    return;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    msg.textContent = "Ukuran berkas melebihi batas maksimal 5 MB.";
    showToast("Ukuran berkas melebihi 5 MB");
    return;
  }

  const kodeVal = document.getElementById("inKode").value.trim();
  const katVal = Number(document.getElementById("inKategori").value);
  const judulVal = document.getElementById("inJudul").value.trim();
  const unitVal = document.getElementById("inUnit").value.trim();
  const tahunVal = Number(document.getElementById("inTahun").value);
  const cleanName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

  // Simulasi mode lokal
  if (!supabaseClient) {
    const nextId = state.arsipAll.reduce((m, d) => Math.max(m, Number(d.id_dokumen) || 0), 0) + 1;
    state.arsipAll.unshift({
      id_dokumen: nextId,
      id_kategori: katVal,
      kode_arsip: kodeVal,
      judul_dokumen: judulVal,
      unit_pengirim: unitVal,
      tahun: tahunVal,
      nama_file: cleanName,
      file_url: "",
      ukuran_kb: Math.max(1, Math.round(file.size / 1024)),
      status: "Aktif",
      is_deleted: false,
      deleted_at: null,
      deleted_by: null
    });
    state.storageCount += 1;
    syncArsipPartitions();
    await logAccess({
      idDokumen: nextId,
      kodeArsip: kodeVal,
      judulDokumen: judulVal,
      aksi: "unggah",
      catatan: `Mengunggah berkas ${cleanName}`
    });
    msg.textContent = "Dokumen berhasil disimpan.";
    showToast("Dokumen baru berhasil disimpan");
    e.target.reset();
    renderAllViews();
    return;
  }

  const btn = document.getElementById("btnSubmitUpload");
  btn.disabled = true;
  msg.textContent = "Menyimpan berkas...";
  let uploadedFileName = null;

  try {
    const { error: upErr } = await supabaseClient.storage.from(BUCKET_NAME).upload(cleanName, file, {
      cacheControl: "3600",
      upsert: false
    });
    if (upErr) throw upErr;
    uploadedFileName = cleanName;

    const { data: pubData } = supabaseClient.storage.from(BUCKET_NAME).getPublicUrl(cleanName);
    const { data: inserted, error: dbErr } = await supabaseClient
      .from("arsip_dokumen")
      .insert({
        id_kategori: katVal,
        kode_arsip: kodeVal,
        judul_dokumen: judulVal,
        unit_pengirim: unitVal,
        tahun: tahunVal,
        nama_file: cleanName,
        file_url: pubData.publicUrl,
        ukuran_kb: Math.max(1, Math.round(file.size / 1024)),
        status: "Aktif"
      })
      .select()
      .single();
    if (dbErr) throw dbErr;

    await logAccess({
      idDokumen: inserted.id_dokumen,
      kodeArsip: inserted.kode_arsip,
      judulDokumen: inserted.judul_dokumen,
      aksi: "unggah",
      catatan: `Mengunggah berkas ${cleanName}`
    });

    msg.textContent = "Dokumen berhasil diunggah dan tersimpan.";
    showToast("Dokumen baru berhasil disimpan");
    e.target.reset();
    if (currentUser && document.getElementById("inPengguna")) {
      document.getElementById("inPengguna").value = currentUser.email || "";
    }
    await loadAllData(false);
  } catch (err) {
    // Rollback file di Storage jika insert DB gagal agar tidak ada file yatim
    if (uploadedFileName) {
      try {
        await supabaseClient.storage.from(BUCKET_NAME).remove([uploadedFileName]);
      } catch (_) {}
    }
    msg.textContent = "Gagal: " + err.message;
    showToast("Gagal mengunggah dokumen");
  } finally {
    btn.disabled = false;
  }
});

// ==================== 11. UPDATE (EDIT DOKUMEN MODAL) ====================
window.openEditModal = function (idDokumen) {
  if (!canAdminAct()) {
    openLoginModal();
    return;
  }
  const doc = getDocById(idDokumen);
  if (!doc) return;

  populateKategoriSelects();
  document.getElementById("editDocId").value = doc.id_dokumen;
  document.getElementById("editKode").value = doc.kode_arsip || "";
  document.getElementById("editKategori").value = String(doc.id_kategori);
  document.getElementById("editJudul").value = doc.judul_dokumen || "";
  document.getElementById("editUnit").value = doc.unit_pengirim || "";
  document.getElementById("editTahun").value = Number(doc.tahun) || 2026;
  document.getElementById("editStatus").value =
    ["Aktif", "Arsip", "Terverifikasi"].includes(doc.status) ? doc.status : "Aktif";
  document.getElementById("editFile").value = "";
  document.getElementById("editMessage").textContent = "";
  document.getElementById("editModal").classList.remove("hidden");
};

function closeEditModal() {
  const modal = document.getElementById("editModal");
  if (modal) modal.classList.add("hidden");
}

document.getElementById("btnCloseEdit").addEventListener("click", closeEditModal);

document.getElementById("editForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = document.getElementById("editMessage");
  const docId = Number(document.getElementById("editDocId").value);
  const oldDoc = getDocById(docId);
  if (!oldDoc) return;

  const newFile = document.getElementById("editFile").files[0] || null;
  if (newFile) {
    if (!ALLOWED_MIMES.has(newFile.type)) {
      msg.textContent = "Format ditolak. Hanya PDF, PNG, atau JPG yang diizinkan.";
      return;
    }
    if (newFile.size > MAX_FILE_SIZE_BYTES) {
      msg.textContent = "Ukuran berkas pengganti melebihi batas 5 MB.";
      return;
    }
  }

  const updateFields = {
    kode_arsip: document.getElementById("editKode").value.trim(),
    id_kategori: Number(document.getElementById("editKategori").value),
    judul_dokumen: document.getElementById("editJudul").value.trim(),
    unit_pengirim: document.getElementById("editUnit").value.trim(),
    tahun: Number(document.getElementById("editTahun").value),
    status: document.getElementById("editStatus").value
  };

  if (!supabaseClient) {
    Object.assign(oldDoc, updateFields);
    if (newFile) {
      oldDoc.nama_file = `${Date.now()}_${newFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      oldDoc.ukuran_kb = Math.max(1, Math.round(newFile.size / 1024));
    }
    await logAccess({
      idDokumen: docId,
      kodeArsip: oldDoc.kode_arsip,
      judulDokumen: oldDoc.judul_dokumen,
      aksi: "perbarui",
      catatan: `Memperbarui metadata dokumen (status: ${oldDoc.status})`
    });
    closeEditModal();
    renderAllViews();
    showToast("Perubahan dokumen berhasil disimpan");
    return;
  }

  const btn = document.getElementById("btnSubmitEdit");
  btn.disabled = true;
  msg.textContent = "Menyimpan perubahan...";
  let uploadedName = null;

  try {
    if (state.schemaReady) {
      updateFields.updated_at = new Date().toISOString();
    }

    if (newFile) {
      const cleanName = `${Date.now()}_${newFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { error: upErr } = await supabaseClient.storage.from(BUCKET_NAME).upload(cleanName, newFile, {
        cacheControl: "3600",
        upsert: false
      });
      if (upErr) throw upErr;
      uploadedName = cleanName;
      const { data: pubData } = supabaseClient.storage.from(BUCKET_NAME).getPublicUrl(cleanName);
      updateFields.nama_file = cleanName;
      updateFields.file_url = pubData.publicUrl;
      updateFields.ukuran_kb = Math.max(1, Math.round(newFile.size / 1024));
    }

    const { error: dbErr } = await supabaseClient
      .from("arsip_dokumen")
      .update(updateFields)
      .eq("id_dokumen", docId);
    if (dbErr) throw dbErr;

    // Hapus file lama hanya jika diganti dan tidak dipakai dokumen lain
    if (uploadedName && oldDoc.nama_file && oldDoc.nama_file !== uploadedName) {
      const stillShared = state.arsipAll.some(
        (d) => Number(d.id_dokumen) !== docId && d.nama_file === oldDoc.nama_file
      );
      if (!stillShared) {
        await supabaseClient.storage.from(BUCKET_NAME).remove([oldDoc.nama_file]);
      }
    }

    await logAccess({
      idDokumen: docId,
      kodeArsip: updateFields.kode_arsip,
      judulDokumen: updateFields.judul_dokumen,
      aksi: "perbarui",
      catatan: uploadedName
        ? `Perbarui metadata & ganti file menjadi ${uploadedName}`
        : `Perbarui metadata dokumen (status: ${updateFields.status})`
    });

    closeEditModal();
    showToast("Dokumen berhasil diperbarui");
    await loadAllData(false);
  } catch (err) {
    if (uploadedName) {
      try {
        await supabaseClient.storage.from(BUCKET_NAME).remove([uploadedName]);
      } catch (_) {}
    }
    msg.textContent = "Gagal: " + err.message;
  } finally {
    btn.disabled = false;
  }
});

// ==================== 12. MODAL KONFIRMASI UMUM ====================
function openConfirmModal({ title, sub = "", message, warning = "", confirmText = "Ya, Lanjutkan", danger = false, onConfirm }) {
  document.getElementById("confirmModalTitle").textContent = title;
  document.getElementById("confirmModalSub").textContent = sub;
  document.getElementById("confirmMessage").textContent = message;

  const warnEl = document.getElementById("confirmWarningBox");
  if (warning) {
    warnEl.textContent = warning;
    warnEl.classList.remove("hidden");
  } else {
    warnEl.classList.add("hidden");
  }

  const execBtn = document.getElementById("btnExecuteConfirm");
  execBtn.textContent = confirmText;
  execBtn.className = danger ? "btn-clay-danger" : "btn-clay-primary";
  pendingConfirmAction = onConfirm;
  document.getElementById("confirmModal").classList.remove("hidden");
}

function closeConfirmModal() {
  const modal = document.getElementById("confirmModal");
  if (modal) modal.classList.add("hidden");
  pendingConfirmAction = null;
}

document.getElementById("btnCloseConfirm").addEventListener("click", closeConfirmModal);
document.getElementById("btnCancelConfirm").addEventListener("click", closeConfirmModal);
document.getElementById("btnExecuteConfirm").addEventListener("click", async () => {
  const action = pendingConfirmAction;
  closeConfirmModal();
  if (typeof action === "function") await action();
});

// ==================== 13. DELETE (SOFT DELETE), RECOVERY & HARD DELETE ====================
window.openSoftDeleteModal = function (idDokumen) {
  if (!canAdminAct()) { openLoginModal(); return; }
  const doc = getDocById(idDokumen);
  if (!doc) return;

  openConfirmModal({
    title: "Pindahkan ke Tempat Sampah",
    sub: doc.kode_arsip,
    message: `Apakah Anda yakin ingin menghapus dokumen "${doc.judul_dokumen}" dari daftar arsip aktif?`,
    warning: "Dokumen tidak langsung hilang permanen dan dapat dipulihkan kembali melalui menu Cadangan & Pemulihan.",
    confirmText: "Hapus ke Tempat Sampah",
    danger: true,
    onConfirm: () => performSoftDelete(idDokumen)
  });
};

async function performSoftDelete(idDokumen) {
  const doc = getDocById(idDokumen);
  if (!doc) return;
  const nowIso = new Date().toISOString();
  const actor = getActorLabel();

  if (!supabaseClient) {
    doc.is_deleted = true;
    doc.status = "Terhapus";
    doc.deleted_at = nowIso;
    doc.deleted_by = actor;
    syncArsipPartitions();
    await logAccess({
      idDokumen,
      kodeArsip: doc.kode_arsip,
      judulDokumen: doc.judul_dokumen,
      aksi: "hapus",
      catatan: "Memindahkan dokumen ke Tempat Sampah"
    });
    renderAllViews();
    showToast("Dokumen dipindahkan ke Tempat Sampah");
    return;
  }

  try {
    if (!state.schemaReady) {
      showToast("Fitur tempat sampah belum aktif saat ini.");
      switchView("backup");
      return;
    }

    const { error } = await supabaseClient
      .from("arsip_dokumen")
      .update({
        is_deleted: true,
        status: "Terhapus",
        deleted_at: nowIso,
        deleted_by: actor,
        updated_at: nowIso
      })
      .eq("id_dokumen", idDokumen);
    if (error) throw error;

    await logAccess({
      idDokumen,
      kodeArsip: doc.kode_arsip,
      judulDokumen: doc.judul_dokumen,
      aksi: "hapus",
      catatan: "Memindahkan dokumen ke Tempat Sampah"
    });

    showToast("Dokumen dipindahkan ke Tempat Sampah");
    await loadAllData(false);
  } catch (err) {
    console.error(err);
    showToast("Gagal menghapus: " + err.message);
  }
}

window.restoreDoc = async function (idDokumen) {
  if (!canAdminAct()) { openLoginModal(); return; }
  const doc = getDocById(idDokumen);
  if (!doc) return;

  if (!supabaseClient) {
    doc.is_deleted = false;
    doc.status = "Aktif";
    doc.deleted_at = null;
    doc.deleted_by = null;
    syncArsipPartitions();
    await logAccess({
      idDokumen,
      kodeArsip: doc.kode_arsip,
      judulDokumen: doc.judul_dokumen,
      aksi: "pulihkan",
      catatan: "Memulihkan dokumen dari Tempat Sampah"
    });
    renderAllViews();
    showToast("Dokumen berhasil dipulihkan!");
    return;
  }

  try {
    const { error } = await supabaseClient
      .from("arsip_dokumen")
      .update({
        is_deleted: false,
        status: "Aktif",
        deleted_at: null,
        deleted_by: null,
        updated_at: new Date().toISOString()
      })
      .eq("id_dokumen", idDokumen);
    if (error) throw error;

    await logAccess({
      idDokumen,
      kodeArsip: doc.kode_arsip,
      judulDokumen: doc.judul_dokumen,
      aksi: "pulihkan",
      catatan: "Memulihkan dokumen dari Tempat Sampah"
    });

    setBackupMessage(`Dokumen ${doc.kode_arsip} berhasil dipulihkan ke daftar arsip aktif.`);
    showToast("Dokumen berhasil dipulihkan!");
    await loadAllData(false);
  } catch (err) {
    setBackupMessage("Gagal memulihkan: " + err.message);
    showToast("Gagal memulihkan dokumen");
  }
};

window.openHardDeleteModal = function (idDokumen) {
  if (!canAdminAct()) { openLoginModal(); return; }
  const doc = getDocById(idDokumen);
  if (!doc) return;

  openConfirmModal({
    title: "Hapus Permanen Dokumen",
    sub: doc.kode_arsip,
    message: `Hapus permanen "${doc.judul_dokumen}" dari database?`,
    warning: "Tindakan ini tidak dapat dibatalkan kecuali dipulihkan dari berkas cadangan. Riwayat akses tetap tersimpan.",
    confirmText: "Hapus Permanen",
    danger: true,
    onConfirm: () => performHardDelete(idDokumen)
  });
};

async function performHardDelete(idDokumen) {
  const doc = getDocById(idDokumen);
  if (!doc) return;
  const sharedFile = state.arsipAll.some(
    (d) => Number(d.id_dokumen) !== Number(idDokumen) && d.nama_file === doc.nama_file
  );

  if (!supabaseClient) {
    await logAccess({
      idDokumen: null,
      kodeArsip: doc.kode_arsip,
      judulDokumen: doc.judul_dokumen,
      aksi: "hapus_permanen",
      catatan: "Menghapus dokumen secara permanen"
    });
    state.arsipAll = state.arsipAll.filter((d) => Number(d.id_dokumen) !== Number(idDokumen));
    if (!sharedFile) state.storageCount = Math.max(0, state.storageCount - 1);
    syncArsipPartitions();
    renderAllViews();
    showToast("Dokumen dihapus permanen");
    return;
  }

  try {
    // Catat log audit sebelum baris dihapus (kode & judul tersimpan di kolom snapshot)
    await logAccess({
      idDokumen: null,
      kodeArsip: doc.kode_arsip,
      judulDokumen: doc.judul_dokumen,
      aksi: "hapus_permanen",
      catatan: sharedFile
        ? `Hapus permanen baris DB (file ${doc.nama_file} dipertahankan karena masih dipakai dokumen lain)`
        : `Hapus permanen baris DB & file ${doc.nama_file}`
    });

    const { error: delErr } = await supabaseClient
      .from("arsip_dokumen")
      .delete()
      .eq("id_dokumen", idDokumen);
    if (delErr) throw delErr;

    if (!sharedFile && doc.nama_file) {
      await supabaseClient.storage.from(BUCKET_NAME).remove([doc.nama_file]);
    }

    setBackupMessage(`Dokumen ${doc.kode_arsip} berhasil dihapus permanen. Log audit tetap tersimpan.`);
    showToast("Dokumen dihapus permanen");
    await loadAllData(false);
  } catch (err) {
    setBackupMessage("Gagal menghapus permanen: " + err.message);
    showToast("Gagal menghapus permanen");
  }
}

// ==================== 14. BACKUP & RECOVERY ENGINE ====================
function buildBackupPayload() {
  const cleanRiwayat = state.riwayat.map((r) => ({
    id_log: r.id_log,
    id_dokumen: r.id_dokumen,
    kode_arsip_log: r.kode_arsip_log || (r.arsip_dokumen && r.arsip_dokumen.kode_arsip) || null,
    judul_dokumen_log: r.judul_dokumen_log || (r.arsip_dokumen && r.arsip_dokumen.judul_dokumen) || null,
    nama_pengguna: r.nama_pengguna,
    aksi: r.aksi,
    catatan: r.catatan || null,
    waktu_akses: r.waktu_akses
  }));

  return {
    app: "ArsipAwan",
    version: "2.1",
    created_at: new Date().toISOString(),
    created_by: getActorLabel(),
    tables: {
      kategori_dokumen: state.kategori,
      arsip_dokumen: state.arsipAll,
      riwayat_akses: cleanRiwayat
    }
  };
}

function sqlVal(v) {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
}

function buildSqlBackupText(payload) {
  const lines = [
    "-- =====================================================================",
    `-- Backup Database ArsipAwan (${payload.created_at})`,
    `-- Dibuat oleh: ${payload.created_by}`,
    "-- Kompatibel dengan PostgreSQL / Supabase SQL Editor",
    "-- =====================================================================",
    "BEGIN;",
    ""
  ];

  (payload.tables.kategori_dokumen || []).forEach((k) => {
    lines.push(
      `INSERT INTO kategori_dokumen (id_kategori, kode_kategori, nama_kategori, keterangan) VALUES (${sqlVal(k.id_kategori)}, ${sqlVal(k.kode_kategori)}, ${sqlVal(k.nama_kategori)}, ${sqlVal(k.keterangan)}) ON CONFLICT (id_kategori) DO UPDATE SET kode_kategori = EXCLUDED.kode_kategori, nama_kategori = EXCLUDED.nama_kategori, keterangan = EXCLUDED.keterangan;`
    );
  });
  lines.push("");

  (payload.tables.arsip_dokumen || []).forEach((a) => {
    lines.push(
      `INSERT INTO arsip_dokumen (id_dokumen, id_kategori, kode_arsip, judul_dokumen, unit_pengirim, tahun, nama_file, file_url, ukuran_kb, status, is_deleted, deleted_at, deleted_by, created_at, updated_at) VALUES (${sqlVal(a.id_dokumen)}, ${sqlVal(a.id_kategori)}, ${sqlVal(a.kode_arsip)}, ${sqlVal(a.judul_dokumen)}, ${sqlVal(a.unit_pengirim)}, ${sqlVal(a.tahun)}, ${sqlVal(a.nama_file)}, ${sqlVal(a.file_url)}, ${sqlVal(a.ukuran_kb)}, ${sqlVal(a.status)}, ${sqlVal(Boolean(a.is_deleted))}, ${sqlVal(a.deleted_at || null)}, ${sqlVal(a.deleted_by || null)}, ${sqlVal(a.created_at || new Date().toISOString())}, ${sqlVal(a.updated_at || new Date().toISOString())}) ON CONFLICT (id_dokumen) DO UPDATE SET id_kategori = EXCLUDED.id_kategori, kode_arsip = EXCLUDED.kode_arsip, judul_dokumen = EXCLUDED.judul_dokumen, unit_pengirim = EXCLUDED.unit_pengirim, tahun = EXCLUDED.tahun, nama_file = EXCLUDED.nama_file, file_url = EXCLUDED.file_url, ukuran_kb = EXCLUDED.ukuran_kb, status = EXCLUDED.status, is_deleted = EXCLUDED.is_deleted, deleted_at = EXCLUDED.deleted_at, deleted_by = EXCLUDED.deleted_by, updated_at = EXCLUDED.updated_at;`
    );
  });
  lines.push("");

  (payload.tables.riwayat_akses || []).forEach((r) => {
    lines.push(
      `INSERT INTO riwayat_akses (id_log, id_dokumen, kode_arsip_log, judul_dokumen_log, nama_pengguna, aksi, catatan, waktu_akses) VALUES (${sqlVal(r.id_log)}, ${sqlVal(r.id_dokumen)}, ${sqlVal(r.kode_arsip_log)}, ${sqlVal(r.judul_dokumen_log)}, ${sqlVal(r.nama_pengguna)}, ${sqlVal(r.aksi)}, ${sqlVal(r.catatan)}, ${sqlVal(r.waktu_akses)}) ON CONFLICT (id_log) DO NOTHING;`
    );
  });
  lines.push("");

  lines.push("SELECT setval(pg_get_serial_sequence('kategori_dokumen', 'id_kategori'), COALESCE((SELECT MAX(id_kategori) FROM kategori_dokumen), 1));");
  lines.push("SELECT setval(pg_get_serial_sequence('arsip_dokumen', 'id_dokumen'), COALESCE((SELECT MAX(id_dokumen) FROM arsip_dokumen), 1));");
  lines.push("SELECT setval(pg_get_serial_sequence('riwayat_akses', 'id_log'), COALESCE((SELECT MAX(id_log) FROM riwayat_akses), 1));");
  lines.push("COMMIT;");
  return lines.join("\n");
}

function triggerFileDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function makeTimestampSlug() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

document.getElementById("btnCreateSnapshot").addEventListener("click", async () => {
  if (!canAdminAct()) { openLoginModal(); return; }
  const labelInput = document.getElementById("snapshotNameInput");
  const customName = labelInput.value.trim();
  const namaBackup = customName || `Snapshot ${makeTimestampSlug()}`;
  const payload = buildBackupPayload();

  if (!supabaseClient) {
    const nextId = state.snapshots.reduce((m, s) => Math.max(m, Number(s.id_backup) || 0), 0) + 1;
    state.snapshots.unshift({
      id_backup: nextId,
      nama_backup: namaBackup,
      catatan: "Salinan cadangan data",
      dibuat_oleh: getActorLabel(),
      jumlah_kategori: payload.tables.kategori_dokumen.length,
      jumlah_arsip: payload.tables.arsip_dokumen.length,
      jumlah_riwayat: payload.tables.riwayat_akses.length,
      data_snapshot: payload,
      created_at: payload.created_at
    });
    labelInput.value = "";
    await logAccess({ aksi: "backup", catatan: `Membuat snapshot cloud lokal: ${namaBackup}` });
    setBackupMessage(`Snapshot "${namaBackup}" berhasil disimpan.`);
    showToast("Cadangan berhasil disimpan");
    renderAllViews();
    return;
  }

  try {
    if (!state.schemaReady) {
      setBackupMessage("Fitur cadangan belum aktif sepenuhnya saat ini.");
      return;
    }
    const { error } = await supabaseClient.from("backup_snapshots").insert({
      nama_backup: namaBackup,
      catatan: `Cadangan manual (${payload.tables.arsip_dokumen.length} dokumen, ${payload.tables.riwayat_akses.length} catatan)`,
      dibuat_oleh: getActorLabel(),
      jumlah_kategori: payload.tables.kategori_dokumen.length,
      jumlah_arsip: payload.tables.arsip_dokumen.length,
      jumlah_riwayat: payload.tables.riwayat_akses.length,
      data_snapshot: payload
    });
    if (error) throw error;

    labelInput.value = "";
    await logAccess({ aksi: "backup", catatan: `Membuat snapshot cloud: ${namaBackup}` });
    setBackupMessage(`Cadangan "${namaBackup}" berhasil disimpan.`);
    showToast("Cadangan berhasil disimpan");
    await loadAllData(false);
  } catch (err) {
    setBackupMessage("Gagal membuat snapshot: " + err.message);
    showToast("Gagal membuat snapshot");
  }
});

document.getElementById("btnDownloadJson").addEventListener("click", async () => {
  if (!canAdminAct()) { openLoginModal(); return; }
  const payload = buildBackupPayload();
  const fname = `backup_arsip_awan_${makeTimestampSlug()}.json`;
  triggerFileDownload(JSON.stringify(payload, null, 2), fname, "application/json");
  await logAccess({ aksi: "backup", catatan: `Mengunduh backup JSON: ${fname}` });
  setBackupMessage(`Berkas cadangan "${fname}" berhasil diunduh.`);
  showToast("Berkas cadangan berhasil diunduh");
  if (supabaseClient) await loadAllData(false);
  else renderAllViews();
});

document.getElementById("btnDownloadSql").addEventListener("click", async () => {
  if (!canAdminAct()) { openLoginModal(); return; }
  const payload = buildBackupPayload();
  const fname = `backup_arsip_awan_${makeTimestampSlug()}.sql`;
  triggerFileDownload(buildSqlBackupText(payload), fname, "application/sql");
  await logAccess({ aksi: "backup", catatan: `Mengunduh backup SQL: ${fname}` });
  setBackupMessage(`Berkas arsip "${fname}" berhasil diunduh.`);
  showToast("Berkas arsip berhasil diunduh");
  if (supabaseClient) await loadAllData(false);
  else renderAllViews();
});

document.getElementById("importBackupFile").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || "{}"));
      if (!parsed.tables || !Array.isArray(parsed.tables.arsip_dokumen)) {
        throw new Error("Format file JSON bukan backup ArsipAwan yang valid.");
      }
      openConfirmModal({
        title: "Pulihkan dari File Backup",
        sub: file.name,
        message: `Pulihkan ${parsed.tables.arsip_dokumen.length} arsip, ${(parsed.tables.kategori_dokumen || []).length} kategori, dan ${(parsed.tables.riwayat_akses || []).length} log dari file JSON ini?`,
        warning: "Data yang sesuai akan diselaraskan kembali sesuai isi berkas cadangan.",
        confirmText: "Pulihkan Sekarang",
        danger: false,
        onConfirm: () => restoreFromPayload(parsed, `file ${file.name}`)
      });
    } catch (err) {
      setBackupMessage("File backup tidak valid: " + err.message);
      showToast("Format backup JSON tidak valid");
    } finally {
      e.target.value = "";
    }
  };
  reader.readAsText(file);
});

window.downloadSnapshotById = async function (idBackup) {
  if (!canAdminAct()) { openLoginModal(); return; }
  if (!supabaseClient) {
    const snap = state.snapshots.find((s) => Number(s.id_backup) === Number(idBackup));
    if (!snap) return;
    const fname = `snapshot_${idBackup}_${makeTimestampSlug()}.json`;
    triggerFileDownload(JSON.stringify(snap.data_snapshot, null, 2), fname, "application/json");
    showToast("Snapshot JSON diunduh");
    return;
  }
  try {
    const { data, error } = await supabaseClient
      .from("backup_snapshots")
      .select("nama_backup, data_snapshot")
      .eq("id_backup", idBackup)
      .single();
    if (error) throw error;
    const slug = String(data.nama_backup || "snapshot").replace(/[^a-zA-Z0-9_-]/g, "_");
    triggerFileDownload(JSON.stringify(data.data_snapshot, null, 2), `${slug}.json`, "application/json");
    showToast("Snapshot JSON diunduh");
  } catch (err) {
    setBackupMessage("Gagal mengunduh snapshot: " + err.message);
  }
};

window.confirmRestoreSnapshot = function (idBackup) {
  if (!canAdminAct()) { openLoginModal(); return; }
  const snap = state.snapshots.find((s) => Number(s.id_backup) === Number(idBackup));
  if (!snap) return;

  openConfirmModal({
    title: "Pulihkan dari Cadangan",
    sub: snap.nama_backup,
    message: `Pulihkan database ke titik "${snap.nama_backup}" (${snap.jumlah_arsip} arsip, ${snap.jumlah_riwayat} log)?`,
    warning: "Data saat ini yang memiliki ID sama akan diselaraskan kembali sesuai isi snapshot.",
    confirmText: "Pulihkan Data",
    danger: false,
    onConfirm: async () => {
      if (!supabaseClient) {
        await restoreFromPayload(snap.data_snapshot, `snapshot "${snap.nama_backup}"`);
        return;
      }
      try {
        const { data, error } = await supabaseClient
          .from("backup_snapshots")
          .select("data_snapshot")
          .eq("id_backup", idBackup)
          .single();
        if (error) throw error;
        await restoreFromPayload(data.data_snapshot, `snapshot "${snap.nama_backup}"`);
      } catch (err) {
        setBackupMessage("Gagal memuat snapshot: " + err.message);
      }
    }
  });
};

window.confirmDeleteSnapshot = function (idBackup) {
  if (!canAdminAct()) { openLoginModal(); return; }
  const snap = state.snapshots.find((s) => Number(s.id_backup) === Number(idBackup));
  if (!snap) return;

  openConfirmModal({
    title: "Hapus Cadangan",
    sub: snap.nama_backup,
    message: `Hapus snapshot "${snap.nama_backup}" dari daftar cadangan cloud?`,
    warning: "Menghapus snapshot tidak mengubah data arsip aktif Anda.",
    confirmText: "Hapus Cadangan",
    danger: true,
    onConfirm: async () => {
      if (!supabaseClient) {
        state.snapshots = state.snapshots.filter((s) => Number(s.id_backup) !== Number(idBackup));
        renderAllViews();
        showToast("Cadangan berhasil dihapus");
        return;
      }
      try {
        const { error } = await supabaseClient.from("backup_snapshots").delete().eq("id_backup", idBackup);
        if (error) throw error;
        showToast("Cadangan berhasil dihapus");
        await loadAllData(false);
      } catch (err) {
        setBackupMessage("Gagal menghapus snapshot: " + err.message);
      }
    }
  });
};

async function restoreFromPayload(payload, sourceLabel) {
  const katRows = payload.tables.kategori_dokumen || [];
  const arsRows = payload.tables.arsip_dokumen || [];
  const logRows = payload.tables.riwayat_akses || [];

  if (!supabaseClient) {
    state.kategori = katRows.map((k) => ({ ...k }));
    state.arsipAll = arsRows.map((a) => ({ ...a }));
    state.riwayat = logRows.map((r) => ({ ...r }));
    syncArsipPartitions();
    await logAccess({ aksi: "pulihkan", catatan: `Memulihkan data dari ${sourceLabel}` });
    setBackupMessage(`Pemulihan berhasil dari ${sourceLabel}.`);
    showToast("Data berhasil dipulihkan");
    renderAllViews();
    return;
  }

  try {
    setBackupMessage(`Memulihkan data dari ${sourceLabel}...`);

    // 1. Upsert kategori_dokumen terlebih dahulu (induk FK)
    if (katRows.length) {
      const { error: katErr } = await supabaseClient
        .from("kategori_dokumen")
        .upsert(katRows, { onConflict: "id_kategori" });
      if (katErr) throw katErr;
    }

    // 2. Upsert arsip_dokumen (anak kategori_dokumen)
    if (arsRows.length) {
      const { error: arsErr } = await supabaseClient
        .from("arsip_dokumen")
        .upsert(arsRows, { onConflict: "id_dokumen" });
      if (arsErr) throw arsErr;
    }

    // 3. Upsert riwayat_akses (anak arsip_dokumen)
    if (logRows.length) {
      const cleanLogs = logRows.map((r) => ({
        id_log: r.id_log,
        id_dokumen: r.id_dokumen,
        kode_arsip_log: r.kode_arsip_log || null,
        judul_dokumen_log: r.judul_dokumen_log || null,
        nama_pengguna: r.nama_pengguna,
        aksi: r.aksi,
        catatan: r.catatan || null,
        waktu_akses: r.waktu_akses
      }));
      const { error: logErr } = await supabaseClient
        .from("riwayat_akses")
        .upsert(cleanLogs, { onConflict: "id_log" });
      if (logErr) throw logErr;
    }

    await logAccess({
      aksi: "pulihkan",
      catatan: `Memulihkan data dari ${sourceLabel} (${arsRows.length} arsip, ${logRows.length} catatan)`
    });

    setBackupMessage(`Pemulihan selesai dari ${sourceLabel}.`);
    showToast("Data berhasil dipulihkan");
    await loadAllData(false);
  } catch (err) {
    console.error(err);
    setBackupMessage("Gagal recovery: " + err.message);
    showToast("Gagal memulihkan data");
  }
}

// ==================== 15. SUPABASE AUTH (ADMIN LOGIN & GUARD) ====================
function updateAuthUI() {
  const authCard = document.getElementById("authCard");
  const userText = document.getElementById("authUserText");
  const lockNotice = document.getElementById("authLockNotice");
  const uploadForm = document.getElementById("uploadForm");
  const inPengguna = document.getElementById("inPengguna");
  const backupLock = document.getElementById("backupLockNotice");
  const backupContent = document.getElementById("backupContent");
  const adminOnlyEls = document.querySelectorAll(".admin-only");

  const isPrivileged = !supabaseClient || Boolean(currentUser);

  adminOnlyEls.forEach((el) => el.classList.toggle("hidden", !isPrivileged));

  if (!supabaseClient) {
    if (authCard) authCard.classList.add("hidden");
    if (lockNotice) lockNotice.classList.add("hidden");
    if (uploadForm) uploadForm.classList.remove("hidden");
    if (backupLock) backupLock.classList.add("hidden");
    if (backupContent) backupContent.classList.remove("hidden");
    renderAllViews();
    return;
  }

  if (currentUser) {
    if (authCard) authCard.classList.remove("hidden");
    if (userText) userText.textContent = currentUser.email || "Pengelola";
    if (lockNotice) lockNotice.classList.add("hidden");
    if (uploadForm) uploadForm.classList.remove("hidden");
    if (backupLock) backupLock.classList.add("hidden");
    if (backupContent) backupContent.classList.remove("hidden");
    if (inPengguna) {
      inPengguna.value = currentUser.email || "";
      inPengguna.readOnly = true;
    }
  } else {
    if (authCard) authCard.classList.add("hidden");
    if (lockNotice) lockNotice.classList.remove("hidden");
    if (uploadForm) uploadForm.classList.add("hidden");
    if (backupLock) backupLock.classList.remove("hidden");
    if (backupContent) backupContent.classList.add("hidden");
    if (inPengguna) {
      inPengguna.value = "";
      inPengguna.readOnly = false;
    }
    const activeBtn = document.querySelector(".nav-btn.active");
    if (activeBtn && (activeBtn.dataset.view === "unggah" || activeBtn.dataset.view === "backup")) {
      switchView("arsip");
    }
  }
  renderArsipTable();
}

function openLoginModal() {
  closeMobileDrawer();
  const modal = document.getElementById("loginModal");
  const msg = document.getElementById("loginMessage");
  if (msg) msg.textContent = "";
  if (modal) modal.classList.remove("hidden");
}

function closeLoginModal() {
  const modal = document.getElementById("loginModal");
  if (modal) modal.classList.add("hidden");
}

async function initAuthSession() {
  if (!supabaseClient) {
    updateAuthUI();
    return;
  }
  try {
    const { data } = await supabaseClient.auth.getSession();
    currentUser = data && data.session ? data.session.user : null;
    updateAuthUI();
    checkPrivateLoginTrigger();
    supabaseClient.auth.onAuthStateChange((_event, session) => {
      currentUser = session ? session.user : null;
      updateAuthUI();
      loadAllData(false);
    });
  } catch (err) {
    console.error("Auth init error:", err);
  }
}

document.getElementById("btnCloseLogin").addEventListener("click", closeLoginModal);

// Pintu masuk privat pengelola: URL #admin / ?admin, Ctrl+Shift+A, atau ketuk logo 5x
function checkPrivateLoginTrigger() {
  const hash = (window.location.hash || "").toLowerCase();
  const params = new URLSearchParams(window.location.search || "");
  if (supabaseClient && !currentUser && (hash === "#admin" || params.has("admin"))) {
    openLoginModal();
  }
}
window.addEventListener("hashchange", checkPrivateLoginTrigger);

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "a") {
    if (supabaseClient && !currentUser) {
      e.preventDefault();
      openLoginModal();
    }
  }
});

(function initLogoTapLogin() {
  const logoEl = document.getElementById("brandLockup");
  if (!logoEl) return;
  let tapCount = 0;
  let tapTimer = null;
  logoEl.addEventListener("click", () => {
    if (!supabaseClient || currentUser) return;
    tapCount += 1;
    clearTimeout(tapTimer);
    if (tapCount >= 5) {
      tapCount = 0;
      openLoginModal();
      return;
    }
    tapTimer = setTimeout(() => { tapCount = 0; }, 1600);
  });
})();

document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = document.getElementById("loginMessage");
  if (!supabaseClient) {
    msg.textContent = "Layanan masuk belum tersedia saat ini.";
    return;
  }
  const btn = document.getElementById("btnSubmitLogin");
  btn.disabled = true;
  msg.textContent = "Memverifikasi akun...";
  try {
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) throw error;
    currentUser = data.user;
    updateAuthUI();
    e.target.reset();
    closeLoginModal();
    showToast("Berhasil masuk sebagai pengelola");
    await loadAllData(false);
  } catch (err) {
    msg.textContent = "Gagal masuk: " + err.message;
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btnLogout").addEventListener("click", async () => {
  if (!supabaseClient) return;
  await supabaseClient.auth.signOut();
  currentUser = null;
  updateAuthUI();
  showToast("Anda telah keluar dari sesi pengelola");
  await loadAllData(false);
});

// Event listeners
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});
document.getElementById("btnQuickUpload").addEventListener("click", () => switchView("unggah"));
document.getElementById("searchInput").addEventListener("input", renderArsipTable);
document.getElementById("filterKategori").addEventListener("change", renderArsipTable);
document.getElementById("filterTahun").addEventListener("change", renderArsipTable);
document.getElementById("riwayatSearchInput").addEventListener("input", renderRiwayatTable);
document.getElementById("filterAksi").addEventListener("change", renderRiwayatTable);
document.getElementById("sortRiwayat").addEventListener("change", renderRiwayatTable);
document.getElementById("btnRefresh").addEventListener("click", () => loadAllData(true));
window.addEventListener("resize", () => moveMorphPill(document.querySelector(".nav-btn.active")));

// Boot sequence
window.addEventListener("load", () => {
  moveMorphPill(document.querySelector(".nav-btn.active"));
  initVantaHero(document.documentElement.getAttribute("data-theme") || "dark");
  initRoughNotation();
  initFeatureLottie();
  initAuthSession();
  loadAllData(false);
});
