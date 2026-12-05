// =====================================================================
// app.js - Integrasi ArsipAwan <-> Supabase + Dual Theme + Morph + Parallax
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

let state = {
  kategori: [],
  arsip: [],
  riwayat: [],
  storageCount: 0
};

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

// ==================== 1. DUAL THEME (GELAP: HITAM-MERAH | TERANG: PUTIH-MERAH) ====================
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try { localStorage.setItem("arsipawan_theme", theme); } catch (_) {}
  const txt = document.getElementById("themeModeText");
  if (txt) {
    txt.textContent =
      theme === "dark"
        ? "Tema Gelap (Hitam & Merah)"
        : "Tema Terang (Putih & Merah)";
  }
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(cur === "dark" ? "light" : "dark");
}

(function initTheme() {
  let saved = "dark";
  try {
    const ls = localStorage.getItem("arsipawan_theme");
    if (ls === "light" || ls === "dark") saved = ls;
  } catch (_) {}
  applyTheme(saved);
  const dBtn = document.getElementById("themeToggleDesktop");
  const mBtn = document.getElementById("themeToggleMobile");
  if (dBtn) dBtn.addEventListener("click", toggleTheme);
  if (mBtn) mBtn.addEventListener("click", toggleTheme);
})();

// ==================== 2. MORPHING NAVIGATION PILL & VIEW SWITCH ====================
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
    void panel.offsetWidth; // trigger smooth morph animation
    panel.classList.add("view-active");
  }

  const meta = {
    arsip: ["Repositori Arsip Dokumen", "Pengelolaan surat dan dokumen resmi terhubung ke database PostgreSQL serta Cloud Storage."],
    unggah: ["Unggah Dokumen Baru", "Kirim berkas PDF ke bucket arsip-dokumen dan simpan metadata relasional secara otomatis."],
    riwayat: ["Log Riwayat Akses Dokumen", "Pantau aktivitas unggah, pratinjau, dan unduh dokumen dari tabel riwayat_akses."]
  };
  if (meta[target]) {
    document.getElementById("pageTitle").textContent = meta[target][0];
    document.getElementById("pageDesc").textContent = meta[target][1];
  }
  closeMobileDrawer();
}

// ==================== 3. PARALLAX SCROLLING ENGINE ====================
(function initParallax() {
  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReduced) return;

  const layers = document.querySelectorAll(".parallax-layer[data-speed]");
  const hero = document.querySelector(".hero-header[data-parallax]");
  let ticking = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      const y = window.scrollY || window.pageYOffset || 0;
      layers.forEach((el) => {
        const sp = parseFloat(el.dataset.speed || "0.15");
        el.style.transform = `translate3d(0, ${Math.round(-y * sp)}px, 0)`;
      });
      if (hero && window.innerWidth > 900) {
        const offset = Math.min(y * 0.05, 18);
        hero.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
      } else if (hero) {
        hero.style.transform = "none";
      }
      ticking = false;
    });
  }

  window.addEventListener("scroll", onScroll, { passive: true });
})();

// ==================== 4. MOBILE RESPONSIVE DRAWER ====================
const sidebarEl = document.getElementById("sidebar");
const overlayEl = document.getElementById("sidebarOverlay");

function openMobileDrawer() {
  sidebarEl.classList.add("open");
  overlayEl.classList.remove("hidden");
  setTimeout(() => moveMorphPill(document.querySelector(".nav-btn.active")), 80);
}
function closeMobileDrawer() {
  sidebarEl.classList.remove("open");
  overlayEl.classList.add("hidden");
}
const btnMobileMenu = document.getElementById("btnMobileMenu");
if (btnMobileMenu) btnMobileMenu.addEventListener("click", openMobileDrawer);
if (overlayEl) overlayEl.addEventListener("click", closeMobileDrawer);

// ==================== 5. SUPABASE DATA & STORAGE INTEGRATION ====================
function setStatusBadge(mode, text) {
  const el = document.getElementById("cloudStatusBadge");
  el.className = "status-pill " + (mode === "ok" ? "status-ok" : "status-demo");
  el.textContent = text;
}

function getKategoriName(idKat) {
  const found = state.kategori.find((k) => k.id_kategori === idKat);
  return found ? `${found.kode_kategori} - ${found.nama_kategori}` : "-";
}

async function loadAllData() {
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
  } catch (err) {
    console.error(err);
    setStatusBadge("demo", "Gagal Koneksi: Cek config.js");
    document.getElementById("arsipTableBody").innerHTML =
      `<tr><td colspan="6" class="empty-cell">Gagal memuat data dari Supabase: ${err.message}</td></tr>`;
  }
}

function populateKategoriSelects() {
  const filterSel = document.getElementById("filterKategori");
  const formSel = document.getElementById("inKategori");
  const prevFilter = filterSel.value;

  filterSel.innerHTML = '<option value="">Semua Kategori</option>';
  formSel.innerHTML = "";
  state.kategori.forEach((k) => {
    filterSel.insertAdjacentHTML("beforeend", `<option value="${k.id_kategori}">${k.nama_kategori}</option>`);
    formSel.insertAdjacentHTML("beforeend", `<option value="${k.id_kategori}">${k.kode_kategori} - ${k.nama_kategori}</option>`);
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
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Tidak ada dokumen yang cocok dengan filter.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map((d) => {
      const hasUrl = d.file_url && d.file_url.startsWith("http");
      const statusCls = d.status === "Arsip" ? "badge-arsip" : "badge-aktif";
      return `
        <tr>
          <td><span class="doc-code">${d.kode_arsip}</span></td>
          <td>
            <div class="doc-title">${d.judul_dokumen}</div>
            <div class="doc-unit">${d.unit_pengirim} | ${d.nama_file} (${d.ukuran_kb} KB)</div>
          </td>
          <td><span class="badge badge-cat">${getKategoriName(d.id_kategori)}</span></td>
          <td>${d.tahun}</td>
          <td><span class="badge ${statusCls}">${d.status}</span></td>
          <td>
            <div class="action-group">
              ${
                hasUrl
                  ? `<button class="btn-sm btn-view" onclick="openPreview(${d.id_dokumen})">Preview</button>
                     <a class="btn-sm btn-dl" href="${d.file_url}" target="_blank" rel="noopener" onclick="logAccess(${d.id_dokumen}, 'unduh', 'Unduh file dari Cloud Storage')">Unduh</a>`
                  : `<span class="doc-unit">Isi config.js &amp; jalankan 05_update_storage_urls.sql</span>`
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
        ? `<span class="doc-code">${r.arsip_dokumen.kode_arsip}</span><div class="doc-unit">${r.arsip_dokumen.judul_dokumen}</div>`
        : `ID Dokumen #${r.id_dokumen}`;
      const waktu = r.waktu_akses ? new Date(r.waktu_akses).toLocaleString("id-ID") : "-";
      return `
        <tr>
          <td>#${r.id_log}</td>
          <td>${docInfo}</td>
          <td>${r.nama_pengguna}</td>
          <td><span class="badge badge-aksi">${r.aksi}</span></td>
          <td>${r.catatan || "-"}</td>
          <td>${waktu}</td>
        </tr>`;
    })
    .join("");
}

async function logAccess(idDokumen, aksi, catatan) {
  if (!supabaseClient) return;
  await supabaseClient.from("riwayat_akses").insert({
    id_dokumen: idDokumen,
    nama_pengguna: document.getElementById("inPengguna").value || "Admin ArsipAwan",
    aksi,
    catatan
  });
}

window.openPreview = async function (idDokumen) {
  const doc = state.arsip.find((d) => d.id_dokumen === idDokumen);
  if (!doc || !doc.file_url) return;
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
    return;
  }

  const file = document.getElementById("inFile").files[0];
  if (!file) return;

  const btn = document.getElementById("btnSubmitUpload");
  btn.disabled = true;
  msg.textContent = "Mengunggah file ke Cloud Storage...";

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
      nama_pengguna: document.getElementById("inPengguna").value.trim(),
      aksi: "unggah",
      catatan: `Mengunggah file ${cleanName} ke bucket ${bucket}`
    });

    msg.textContent = "Berhasil diunggah ke Cloud Storage dan tersimpan di Database!";
    e.target.reset();
    await loadAllData();
  } catch (err) {
    msg.textContent = "Gagal: " + err.message;
  } finally {
    btn.disabled = false;
  }
});

// Event listeners
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});
document.getElementById("btnQuickUpload").addEventListener("click", () => switchView("unggah"));
document.getElementById("searchInput").addEventListener("input", renderArsipTable);
document.getElementById("filterKategori").addEventListener("change", renderArsipTable);
document.getElementById("filterTahun").addEventListener("change", renderArsipTable);
document.getElementById("btnRefresh").addEventListener("click", loadAllData);
window.addEventListener("resize", () => moveMorphPill(document.querySelector(".nav-btn.active")));

// Initial morph pill alignment + data load
window.addEventListener("load", () => {
  moveMorphPill(document.querySelector(".nav-btn.active"));
  loadAllData();
});
