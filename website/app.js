// =====================================================================
// app.js - ArsipAwan v2.0
// Integrasi Supabase + Dual Theme + Morph + Parallax + Vanta.js NET
// + Rough Notation + Lottie (inline JSON) + XSS Sanitization + Toast
// =====================================================================
const cfg = window.ARSIPAWAN_CONFIG || {};
const isConfigured =
  cfg.SUPABASE_URL &&
  cfg.SUPABASE_ANON_KEY &&
  !cfg.SUPABASE_URL.includes("https://bphxwqzaskudohqjivzd.supabase.co") &&
  !cfg.SUPABASE_ANON_KEY.includes("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJwaHh3cXphc2t1ZG9ocWppdnpkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0ODMxMzgsImV4cCI6MjExMjA1OTEzOH0.7R06wOcMhR0S8yg5swMOlUp_T_sX1udVV6p97q4Lu1U");

const supabaseClient =
  isConfigured && window.supabase
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
    : null;

const prefersReducedMotion =
  window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let state = {
  kategori: [],
  arsip: [],
  riwayat: [],
  storageCount: 0
};

let vantaEffect = null;
let roughAnnotation = null;
let currentUser = null;
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIMES = new Set(['application/pdf', 'image/png', 'image/jpeg']);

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
  }, 3000);
}

const DEMO_KATEGORI = [
  { id_kategori: 1, kode_kategori: "SK", nama_kategori: "Surat Keputusan" },
  { id_kategori: 2, kode_kategori: "LAP", nama_kategori: "Laporan Kegiatan" },
  { id_kategori: 3, kode_kategori: "MOU", nama_kategori: "Kontrak & MoU" },
  { id_kategori: 4, kode_kategori: "SOP", nama_kategori: "Panduan & SOP" },
  { id_kategori: 5, kode_kategori: "NOT", nama_kategori: "Notulen Rapat" }
];

const DEMO_ARSIP = [
  { id_dokumen: 1, id_kategori: 1, kode_arsip: "SK/001/IT/2026", judul_dokumen: "Pembentukan Tim Digitalisasi Arsip Berbasis Cloud", unit_pengirim: "Bagian Administrasi Umum", tahun: 2026, nama_file: "SK-2026-001_Pembentukan_Tim_Digitalisasi.pdf", file_url: "", ukuran_kb: 245, status: "Aktif" },
  { id_dokumen: 4, id_kategori: 2, kode_arsip: "LAP/004/INFRA/2026", judul_dokumen: "Evaluasi Kinerja Infrastruktur Cloud Database dan Object Storage", unit_pengirim: "Divisi Infrastruktur TI", tahun: 2026, nama_file: "LAP-2026-004_Evaluasi_Infrastruktur_Cloud.pdf", file_url: "", ukuran_kb: 312, status: "Aktif" },
  { id_dokumen: 7, id_kategori: 3, kode_arsip: "MOU/007/LEG/2026", judul_dokumen: "Kerja Sama Pengelolaan Cadangan Data dan Keamanan Arsip Digital", unit_pengirim: "Bagian Legal & Kerja Sama", tahun: 2026, nama_file: "MOU-2026-007_Kerjasama_Layanan_Data_Center.pdf", file_url: "", ukuran_kb: 280, status: "Aktif" },
  { id_dokumen: 11, id_kategori: 4, kode_arsip: "SOP/011/OPS/2026", judul_dokumen: "Prosedur Baku Backup Database PostgreSQL dan Pemulihan Data", unit_pengirim: "Divisi Operasional TI", tahun: 2026, nama_file: "SOP-2026-011_Prosedur_Backup_dan_Recovery.pdf", file_url: "", ukuran_kb: 264, status: "Aktif" }
];

// ==================== 1. VANTA.JS NET (EFEK LATAR HERO TERUKUR) ====================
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
  } catch (_) {
    // Graceful fallback jika WebGL tidak tersedia di perangkat
  }
}

// ==================== 2. ROUGH NOTATION (HIGHLIGHT KATA KUNCI JUDUL) ====================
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

// ==================== 3. LOTTIE (LOOP PELAN DI SECTION UNGGAH FITUR) ====================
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
  // Fallback SVG bersih jika offline atau reduced-motion aktif
  box.innerHTML =
    '<svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">' +
    '<circle cx="24" cy="24" r="21" stroke="#B81319" stroke-width="2.5" stroke-opacity="0.35"/>' +
    '<path d="M24 31V17M24 17L18 23M24 17L30 23" stroke="#B81319" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';
}

// ==================== 4. DUAL THEME (GELAP: HITAM-MERAH | TERANG: PUTIH-MERAH) ====================
function applyTheme(theme, notify = false) {
  document.documentElement.setAttribute("data-theme", theme);
  try { localStorage.setItem("arsipawan_theme", theme); } catch (_) {}
  const txt = document.getElementById("themeModeText");
  if (txt) {
    txt.textContent = theme === "dark" ? "Mode Gelap" : "Mode Terang";
  }
  initVantaHero(theme);
  if (notify) {
    showToast(theme === "dark" ? "Beralih ke Mode Gelap" : "Beralih ke Mode Terang");
  }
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
      "Kirim berkas PDF ke bucket arsip-dokumen dan catat metadata relasional secara otomatis."
    ],
    riwayat: [
      'Log <span id="heroHighlight">Riwayat Akses</span>',
      "Pantau jejak unggah, pratinjau, dan unduh dokumen secara real-time dari tabel riwayat_akses."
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

// ==================== 7. MOBILE RESPONSIVE DRAWER (FIXED Z-INDEX & SCROLL LOCK) ====================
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
  }
});

// ==================== 8. SUPABASE DATA & STORAGE INTEGRATION ====================
function setStatusBadge(mode, text) {
  const el = document.getElementById("cloudStatusBadge");
  el.className = "status-pill " + (mode === "ok" ? "status-ok" : "status-demo");
  el.textContent = text;
}

function getKategoriName(idKat) {
  const found = state.kategori.find((k) => k.id_kategori === idKat);
  return found ? `${found.kode_kategori} - ${found.nama_kategori}` : "-";
}

async function loadAllData(manual = false) {
  if (!supabaseClient) {
    document.getElementById("setupBanner").classList.remove("hidden");
    setStatusBadge("demo", "Mode Pratinjau (Isi config.js)");
    state.kategori = DEMO_KATEGORI;
    state.arsip = DEMO_ARSIP;
    state.riwayat = [];
    state.storageCount = 6;
    populateKategoriSelects();
    renderStats();
    renderArsipTable();
    renderRiwayatTable();
    if (manual) showToast("Data pratinjau dimuat ulang");
    return;
  }

  try {
    const [katRes, arsRes, logRes, stoRes] = await Promise.all([
      supabaseClient.from("kategori_dokumen").select("*").order("id_kategori"),
      supabaseClient.from("arsip_dokumen").select("*").order("id_dokumen", { ascending: false }),
      supabaseClient
        .from("riwayat_akses")
        .select("*, arsip_dokumen(kode_arsip, judul_dokumen)")
        .order("id_log", { ascending: false }),
      supabaseClient.storage.from(cfg.STORAGE_BUCKET || "arsip-dokumen").list("", { limit: 100 })
    ]);

    if (katRes.error) throw katRes.error;
    if (arsRes.error) throw arsRes.error;
    if (logRes.error) throw logRes.error;

    state.kategori = katRes.data || [];
    state.arsip = arsRes.data || [];
    state.riwayat = logRes.data || [];
    state.storageCount = (stoRes.data || []).filter((f) => f.name && !f.name.startsWith(".")).length;

    document.getElementById("setupBanner").classList.add("hidden");
    setStatusBadge("ok", "Terhubung ke Supabase Cloud");
    populateKategoriSelects();
    renderStats();
    renderArsipTable();
    renderRiwayatTable();
    if (manual) showToast("Data cloud berhasil disinkronkan");
  } catch (err) {
    console.error(err);
    setStatusBadge("demo", "Gagal Koneksi: Cek config.js");
    document.getElementById("arsipTableBody").innerHTML =
      `<tr><td colspan="6" class="empty-cell">Gagal memuat data dari Supabase: ${escapeHtml(err.message)}</td></tr>`;
    showToast("Gagal terhubung ke database cloud");
  }
}

function populateKategoriSelects() {
  const filterSel = document.getElementById("filterKategori");
  const formSel = document.getElementById("inKategori");
  const prevFilter = filterSel.value;

  filterSel.innerHTML = '<option value="">Semua Kategori</option>';
  formSel.innerHTML = "";
  state.kategori.forEach((k) => {
    const label = escapeHtml(k.nama_kategori);
    const fullLabel = `${escapeHtml(k.kode_kategori)} - ${label}`;
    filterSel.insertAdjacentHTML("beforeend", `<option value="${Number(k.id_kategori)}">${label}</option>`);
    formSel.insertAdjacentHTML("beforeend", `<option value="${Number(k.id_kategori)}">${fullLabel}</option>`);
  });
  filterSel.value = prevFilter;
}

function renderStats() {
  document.getElementById("statDocs").textContent = state.arsip.length;
  document.getElementById("statCats").textContent = state.kategori.length;
  document.getElementById("statFiles").textContent = state.storageCount;
  document.getElementById("statTotalRec").textContent =
    state.kategori.length + state.arsip.length + state.riwayat.length;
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
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Tidak ada dokumen yang cocok dengan pencarian atau filter.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map((d) => {
      const hasUrl = d.file_url && isSafeHttpUrl(d.file_url);
      const safeUrl = hasUrl ? escapeHtml(d.file_url) : "";
      const statusCls = d.status === "Arsip" ? "badge-arsip" : "badge-aktif";
      const docId = Number(d.id_dokumen);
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
              ${
                hasUrl
                  ? `<button class="btn-sm btn-view" type="button" onclick="openPreview(${docId})">Preview</button>
                     <a class="btn-sm btn-dl" href="${safeUrl}" target="_blank" rel="noopener" onclick="logAccess(${docId}, 'unduh', 'Unduh file dari Cloud Storage')">Unduh</a>`
                  : `<span class="doc-unit">Hubungkan config.js &amp; storage URL</span>`
              }
            </div>
          </td>
        </tr>`;
    })
    .join("");
}

function renderRiwayatTable() {
  const tbody = document.getElementById("riwayatTableBody");
  if (!state.riwayat.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Belum ada data log riwayat akses.</td></tr>';
    return;
  }
  tbody.innerHTML = state.riwayat
    .map((r) => {
      const docInfo = r.arsip_dokumen
        ? `<span class="doc-code">${escapeHtml(r.arsip_dokumen.kode_arsip)}</span><div class="doc-unit">${escapeHtml(r.arsip_dokumen.judul_dokumen)}</div>`
        : `ID Dokumen #${Number(r.id_dokumen)}`;
      const waktu = r.waktu_akses ? new Date(r.waktu_akses).toLocaleString("id-ID") : "-";
      return `
        <tr>
          <td>#${Number(r.id_log)}</td>
          <td>${docInfo}</td>
          <td>${escapeHtml(r.nama_pengguna)}</td>
          <td><span class="badge badge-aksi">${escapeHtml(r.aksi)}</span></td>
          <td>${escapeHtml(r.catatan || "-")}</td>
          <td>${escapeHtml(waktu)}</td>
        </tr>`;
    })
    .join("");
}

async function logAccess(idDokumen, aksi, catatan) {
  if (!supabaseClient) return;
  const actor = (currentUser && currentUser.email) ? currentUser.email : "Pengunjung Publik";
  await supabaseClient.from("riwayat_akses").insert({
    id_dokumen: idDokumen,
    nama_pengguna: actor,
    aksi,
    catatan
  });
}

window.openPreview = async function (idDokumen) {
  const doc = state.arsip.find((d) => d.id_dokumen === idDokumen);
  if (!doc || !doc.file_url || !isSafeHttpUrl(doc.file_url)) return;
  document.getElementById("modalTitle").textContent = doc.judul_dokumen;
  document.getElementById("modalSub").textContent = `${doc.kode_arsip} | ${doc.nama_file}`;
  document.getElementById("modalOpenNew").href = doc.file_url;
  document.getElementById("previewFrame").src = doc.file_url;
  document.getElementById("previewModal").classList.remove("hidden");
  await logAccess(idDokumen, "lihat", "Membuka pratinjau dokumen melalui website");
  loadAllData();
};

document.getElementById("btnCloseModal").addEventListener("click", () => {
  document.getElementById("previewModal").classList.add("hidden");
  document.getElementById("previewFrame").src = "";
});

document.getElementById("uploadForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = document.getElementById("uploadMessage");
  if (!supabaseClient) {
    msg.textContent = "Isi config.js terlebih dahulu agar bisa mengunggah ke Supabase Cloud.";
    showToast("Lengkapi config.js sebelum mengunggah");
    return;
  }

  if (!currentUser) {
    msg.textContent = "Anda wajib masuk sebagai Administrator terlebih dahulu.";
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

  const btn = document.getElementById("btnSubmitUpload");
  btn.disabled = true;
  msg.textContent = "Mengunggah berkas ke Cloud Storage...";

  try {
    const cleanName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const bucket = cfg.STORAGE_BUCKET || "arsip-dokumen";

    const { error: upErr } = await supabaseClient.storage.from(bucket).upload(cleanName, file, {
      cacheControl: "3600",
      upsert: false
    });
    if (upErr) throw upErr;

    const { data: pubData } = supabaseClient.storage.from(bucket).getPublicUrl(cleanName);
    const { data: inserted, error: dbErr } = await supabaseClient
      .from("arsip_dokumen")
      .insert({
        id_kategori: Number(document.getElementById("inKategori").value),
        kode_arsip: document.getElementById("inKode").value.trim(),
        judul_dokumen: document.getElementById("inJudul").value.trim(),
        unit_pengirim: document.getElementById("inUnit").value.trim(),
        tahun: Number(document.getElementById("inTahun").value),
        nama_file: cleanName,
        file_url: pubData.publicUrl,
        ukuran_kb: Math.max(1, Math.round(file.size / 1024)),
        status: "Aktif"
      })
      .select()
      .single();
    if (dbErr) throw dbErr;

    await supabaseClient.from("riwayat_akses").insert({
      id_dokumen: inserted.id_dokumen,
      nama_pengguna: currentUser.email,
      aksi: "unggah",
      catatan: `Mengunggah file ${cleanName} ke bucket ${bucket}`
    });

    msg.textContent = "Berkas berhasil diunggah ke Cloud Storage dan tersimpan di database.";
    showToast("Dokumen baru berhasil diunggah ke cloud");
    e.target.reset();
    await loadAllData();
  } catch (err) {
    msg.textContent = "Gagal: " + err.message;
    showToast("Gagal mengunggah dokumen");
  } finally {
    btn.disabled = false;
  }
});


// ==================== 9. SUPABASE AUTH (ADMIN LOGIN & UPLOAD GUARD) ====================
function updateAuthUI() {
  const userText = document.getElementById("authUserText");
  const btnOpenLogin = document.getElementById("btnOpenLogin");
  const btnLogout = document.getElementById("btnLogout");
  const lockNotice = document.getElementById("authLockNotice");
  const uploadForm = document.getElementById("uploadForm");
  const inPengguna = document.getElementById("inPengguna");

  if (!supabaseClient) {
    if (userText) userText.textContent = "Mode Pratinjau Lokal";
    if (btnOpenLogin) btnOpenLogin.classList.add("hidden");
    if (btnLogout) btnLogout.classList.add("hidden");
    if (lockNotice) lockNotice.classList.add("hidden");
    return;
  }

  if (currentUser) {
    if (userText) userText.textContent = `Admin: ${currentUser.email}`;
    if (btnOpenLogin) btnOpenLogin.classList.add("hidden");
    if (btnLogout) btnLogout.classList.remove("hidden");
    if (lockNotice) lockNotice.classList.add("hidden");
    if (uploadForm) uploadForm.classList.remove("hidden");
    if (inPengguna) {
      inPengguna.value = currentUser.email || "";
      inPengguna.readOnly = true;
    }
  } else {
    if (userText) userText.textContent = "Mode Publik (Baca Saja)";
    if (btnOpenLogin) btnOpenLogin.classList.remove("hidden");
    if (btnLogout) btnLogout.classList.add("hidden");
    if (lockNotice) lockNotice.classList.remove("hidden");
    if (uploadForm) uploadForm.classList.add("hidden");
    if (inPengguna) {
      inPengguna.value = "";
      inPengguna.readOnly = false;
    }
  }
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
    supabaseClient.auth.onAuthStateChange((_event, session) => {
      currentUser = session ? session.user : null;
      updateAuthUI();
    });
  } catch (err) {
    console.error("Auth init error:", err);
  }
}

document.getElementById("btnOpenLogin").addEventListener("click", openLoginModal);
document.getElementById("btnLoginFromUpload").addEventListener("click", openLoginModal);
document.getElementById("btnCloseLogin").addEventListener("click", closeLoginModal);

document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = document.getElementById("loginMessage");
  if (!supabaseClient) {
    msg.textContent = "Konfigurasi Supabase belum diisi di config.js.";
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
    showToast("Berhasil masuk sebagai Administrator");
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
  showToast("Sesi Administrator diakhiri");
});

// Event listeners
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});
document.getElementById("btnQuickUpload").addEventListener("click", () => switchView("unggah"));
document.getElementById("searchInput").addEventListener("input", renderArsipTable);
document.getElementById("filterKategori").addEventListener("change", renderArsipTable);
document.getElementById("filterTahun").addEventListener("change", renderArsipTable);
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
