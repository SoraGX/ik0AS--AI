/* ikoAS AI - app.js : antarmuka. Logika pencarian ada di core.js (window.IkoCore). */
(function () {
  'use strict';
  const C = window.IkoCore;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  const ui = {
    narration: $('narration'), btnSearch: $('btnSearch'), btnClear: $('btnClear'), btnExport: $('btnExport'),
    status: $('status'), results: $('results'), perScene: $('perScene'),
    srcCommons: $('srcCommons'), srcArchive: $('srcArchive'), commercialOnly: $('commercialOnly')
  };

  let runId = 0;
  const shown = []; // semua hasil yang tampil, untuk ekspor kredit

  function setStatus(msg, kind) {
    ui.status.textContent = msg || '';
    ui.status.className = 'status' + (kind ? ' ' + kind : '');
  }

  function fmtSize(b) {
    if (!b) return '';
    if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
    if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(b / 1024)) + ' KB';
  }
  function fmtDur(s) {
    if (!s) return '';
    s = Math.round(s);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function fileName(item) {
    const ext = /webm/.test(item.mime) ? 'webm' : /ogg/.test(item.mime) ? 'ogv' : 'mp4';
    let base = item.title.replace(/\.(mp4|webm|ogv)$/i, '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 80) || 'footage';
    return base + '.' + ext;
  }

  /* ---------- Pencarian satu adegan ---------- */
  async function searchScene(queries, opts) {
    const errors = [];
    for (const q of queries) {
      const jobs = [];
      if (opts.commons) jobs.push(['Wikimedia Commons', C.searchCommons(q, opts.limit)]);
      if (opts.archive) jobs.push(['Internet Archive', C.searchArchive(q, opts.limit, { commercialOnly: opts.commercialOnly })]);
      const settled = await Promise.allSettled(jobs.map(j => j[1]));
      const items = [];
      let failed = 0;
      settled.forEach((r, i) => {
        if (r.status === 'fulfilled') r.value.forEach(v => items.push(v));
        else { failed++; errors.push(jobs[i][0] + ': ' + r.reason.message.replace(/^[^:]+: /, '')); }
      });
      if (items.length) return { items, usedQuery: q, errors };
      if (failed === jobs.length) return { items: [], usedQuery: q, errors, allFailed: true }; // jaringan bermasalah, jangan ulang-ulang
    }
    return { items: [], usedQuery: queries[queries.length - 1], errors };
  }

  /* ---------- Unduh ---------- */
  async function download(item, stateEl) {
    const openTab = () => window.open(item.downloadUrl, '_blank', 'noopener');
    if (item.size && item.size > 150 * 1048576) {
      openTab();
      stateEl.textContent = 'File besar (' + fmtSize(item.size) + '): dibuka di tab baru, simpan dari sana.';
      return;
    }
    try {
      stateEl.textContent = 'Mengunduh...';
      const res = await fetch(item.downloadUrl);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const total = Number(res.headers.get('content-length')) || item.size || 0;
      const reader = res.body.getReader();
      const parts = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value); got += value.length;
        stateEl.textContent = total ? 'Mengunduh ' + Math.round(got / total * 100) + '%' : 'Mengunduh ' + fmtSize(got);
      }
      const blob = new Blob(parts, { type: item.mime || 'video/mp4' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fileName(item);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      stateEl.textContent = 'Selesai: ' + fileName(item);
    } catch (e) {
      openTab();
      stateEl.textContent = 'Unduhan langsung diblokir browser; video dibuka di tab baru. Gunakan menu klik-kanan/titik tiga pada video untuk menyimpan.';
    }
  }

  /* ---------- Render ---------- */
  function renderCard(item) {
    const card = el('article', 'card');
    const v = document.createElement('video');
    v.controls = true; v.preload = 'none'; v.playsInline = true;
    if (item.thumb) v.poster = item.thumb;
    v.src = item.previewUrl;
    v.addEventListener('error', () => {
      if (!card.querySelector('.viderr')) {
        const m = el('div', 'meta viderr', 'Preview gagal dimuat di browser ini (format ' + (item.mime || '?') + '). Coba "Buka sumber".');
        m.style.padding = '8px 10px';
        card.insertBefore(m, v.nextSibling);
      }
    });
    card.appendChild(v);

    const body = el('div', 'body');
    body.appendChild(el('div', 'title', item.title));
    const badges = el('div', 'badges');
    badges.appendChild(el('span', 'badge src', item.source));
    if (item.licenseUrl) {
      const a = el('a', 'badge lic', item.license);
      a.href = item.licenseUrl; a.target = '_blank'; a.rel = 'noopener';
      badges.appendChild(a);
    } else {
      badges.appendChild(el('span', 'badge lic', item.license));
    }
    body.appendChild(badges);
    const info = [fmtDur(item.duration), fmtSize(item.size)].filter(Boolean).join(' · ');
    if (info) body.appendChild(el('div', 'meta', info));
    body.appendChild(el('div', 'meta', 'Kreator: ' + item.author));

    const state = el('div', 'dlstate');
    const btns = el('div', 'btns');
    const open = el('a', 'small', 'Buka sumber');
    open.href = item.pageUrl; open.target = '_blank'; open.rel = 'noopener';
    open.setAttribute('role', 'button');
    const dl = el('button', 'small primary', 'Unduh');
    dl.type = 'button';
    dl.addEventListener('click', async () => { dl.disabled = true; await download(item, state); dl.disabled = false; });
    btns.appendChild(open); btns.appendChild(dl);
    body.appendChild(btns); body.appendChild(state);
    card.appendChild(body);
    return card;
  }

  function styleLinkButton(a) {
    a.style.cssText = 'background:var(--panel2);color:var(--text);border:1px solid var(--line);border-radius:10px;padding:6px 10px;font-weight:600;font-size:.85rem;text-decoration:none;display:inline-block;';
  }

  async function runScene(sceneBox, idx, queries, opts, myRun) {
    const msg = sceneBox.querySelector('.scenemsg');
    const grid = sceneBox.querySelector('.grid');
    grid.textContent = '';
    msg.className = 'scenemsg';
    msg.textContent = 'Mencari...';
    const res = await searchScene(queries, opts);
    if (myRun !== runId) return;
    // buang hasil lama adegan ini dari daftar ekspor
    for (let i = shown.length - 1; i >= 0; i--) if (shown[i].scene === idx + 1) shown.splice(i, 1);

    if (res.items.length) {
      msg.textContent = res.items.length + ' video ditemukan untuk "' + res.usedQuery + '".' + (res.errors.length ? ' Catatan: ' + res.errors.join(' | ') : '');
      if (res.errors.length) msg.className = 'scenemsg warn';
      sceneBox.querySelector('.qinput').value = res.usedQuery;
      res.items.forEach(it => {
        grid.appendChild(renderCard(it));
        shown.push(Object.assign({ scene: idx + 1, query: res.usedQuery }, it));
      });
    } else if (res.allFailed || res.errors.length) {
      msg.className = 'scenemsg err';
      msg.textContent = 'Pencarian gagal: ' + res.errors.join(' | ');
    } else {
      msg.className = 'scenemsg warn';
      msg.textContent = 'Tidak ada video ditemukan untuk: ' + queries.join(' / ') + '. Coba ubah kata kunci (lebih umum, bahasa Inggris) lalu klik "Cari ulang".';
    }
    ui.btnExport.disabled = shown.length === 0;
  }

  function currentOpts() {
    return {
      commons: ui.srcCommons.checked, archive: ui.srcArchive.checked,
      limit: Number(ui.perScene.value), commercialOnly: ui.commercialOnly.checked
    };
  }

  async function autoSearch() {
    const text = ui.narration.value.trim();
    if (!text) { setStatus('Isi narasi atau kata kunci dulu.', 'err'); return; }
    const opts = currentOpts();
    if (!opts.commons && !opts.archive) { setStatus('Pilih minimal satu sumber.', 'err'); return; }

    const myRun = ++runId;
    shown.length = 0;
    ui.results.textContent = '';
    ui.btnExport.disabled = true;
    ui.btnSearch.disabled = true;

    const { scenes, merged } = C.splitScenes(text, 12);
    const plan = scenes.map(s => ({ text: s, keywords: C.extractKeywords(s) }));
    const usable = plan.filter(p => p.keywords.length);
    if (!usable.length) {
      setStatus('Tidak ada kata kunci yang bisa diambil dari teks ini. Tulis kata benda yang konkret (contoh: laut, kereta, hutan).', 'err');
      ui.btnSearch.disabled = false;
      return;
    }

    plan.forEach((p, i) => {
      const box = el('section', 'scene');
      box.appendChild(el('h2', '', 'Adegan ' + (i + 1)));
      box.appendChild(el('p', 'text', p.text));
      const row = el('div', 'queryrow');
      const inp = el('input', 'qinput'); inp.type = 'text'; inp.value = p.keywords.slice(0, 2).join(' ');
      inp.setAttribute('aria-label', 'Kata kunci pencarian adegan ' + (i + 1));
      const btn = el('button', 'small', 'Cari ulang'); btn.type = 'button';
      const rerun = () => {
        const q = inp.value.trim();
        if (!q) return;
        runScene(box, i, [q], currentOpts(), runId);
      };
      btn.addEventListener('click', rerun);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') rerun(); });
      row.appendChild(inp); row.appendChild(btn);
      box.appendChild(row);
      box.appendChild(el('p', 'scenemsg', p.keywords.length ? 'Menunggu...' : 'Tidak ada kata kunci otomatis. Ketik sendiri lalu klik "Cari ulang".'));
      box.appendChild(el('div', 'grid'));
      ui.results.appendChild(box);
    });
    // Rapikan tombol tautan "Buka sumber" (elemen <a>)
    const boxes = ui.results.querySelectorAll('.scene');

    setStatus((merged ? 'Narasi panjang digabung menjadi 12 adegan. ' : '') + 'Mencari ' + usable.length + ' adegan...', 'busy');
    let done = 0;
    for (let i = 0; i < plan.length; i++) {
      if (myRun !== runId) return;
      if (!plan[i].keywords.length) continue;
      await runScene(boxes[i], i, C.buildQueries(plan[i].keywords), opts, myRun);
      done++;
      setStatus('Selesai ' + done + ' dari ' + usable.length + ' adegan...', 'busy');
    }
    if (myRun !== runId) return;
    ui.results.querySelectorAll('.card .btns a').forEach(styleLinkButton);
    setStatus('Selesai. ' + shown.length + ' video ditampilkan dari ' + usable.length + ' adegan.', '');
    ui.btnSearch.disabled = false;
  }

  // Tautan "Buka sumber" yang dibuat saat "Cari ulang" juga perlu gaya tombol.
  new MutationObserver(() => {
    ui.results.querySelectorAll('.card .btns a:not([data-styled])').forEach(a => { styleLinkButton(a); a.dataset.styled = '1'; });
  }).observe(ui.results, { childList: true, subtree: true });

  function exportCredits() {
    const data = shown.map(s => ({
      scene: s.scene, query: s.query, title: s.title, source: s.source, creator: s.author,
      license: s.license, licenseUrl: s.licenseUrl, sourcePage: s.pageUrl, fileUrl: s.downloadUrl
    }));
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'ikoas-kredit-footage.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  ui.btnSearch.addEventListener('click', autoSearch);
  ui.btnClear.addEventListener('click', () => {
    runId++; shown.length = 0; ui.results.textContent = ''; ui.narration.value = '';
    ui.btnExport.disabled = true; ui.btnSearch.disabled = false; setStatus('');
  });
  ui.btnExport.addEventListener('click', exportCredits);
})();
