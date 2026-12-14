/* ikoAS AI - core.js
 * Logika murni (tanpa DOM): pemecah adegan, ekstraksi kata kunci, pencarian
 * Wikimedia Commons dan Internet Archive. Dipakai oleh app.js dan test.js.
 * Tidak memakai API key apa pun. */
(function (root) {
  'use strict';

  /* ---------- Kamus dan stopword ---------- */
  const STOP = new Set((
    'yang dan di ke dari untuk pada dengan ini itu adalah akan juga atau tidak ada dalam oleh sebagai ' +
    'karena saat ketika lalu kemudian sudah telah masih sangat para saya kami kita mereka dia nya lebih ' +
    'bisa dapat agar sehingga hingga serta bahwa jadi pun lah kah tapi namun setelah sebelum antara ' +
    'seperti kenapa mengapa bagaimana apa siapa kapan dimana mana berapa semua setiap banyak beberapa ' +
    'hanya bukan belum sedang telah harus mau ingin punya miliki menjadi terjadi dulu kini sekarang ' +
    'the a an and or of to in on at for with by from is are was were be been being this that these those ' +
    'it its as into over under about than then so but not no yes you your i we they he she his her their ' +
    'our them us has have had do does did will would can could should may might also just very more most ' +
    'video footage'
  ).split(/\s+/));

  // Indonesia -> Inggris (kata benda/aktivitas visual). Frasa dua kata dicek lebih dulu.
  const ID_EN = {
    'gunung berapi': 'volcano', 'rumah sakit': 'hospital', 'sepak bola': 'football', 'lampu lalu lintas': 'traffic light',
    'padi': 'rice', 'sawah': 'rice field', 'laut': 'sea', 'samudra': 'ocean', 'pantai': 'beach', 'ombak': 'waves',
    'hutan': 'forest', 'gunung': 'mountain', 'kota': 'city', 'desa': 'village', 'jalan': 'road', 'mobil': 'car',
    'motor': 'motorcycle', 'sepeda': 'bicycle', 'kereta': 'train', 'pesawat': 'airplane', 'kapal': 'ship',
    'perahu': 'boat', 'hujan': 'rain', 'api': 'fire', 'air': 'water', 'sungai': 'river', 'danau': 'lake',
    'air terjun': 'waterfall', 'matahari': 'sun', 'bulan': 'moon', 'malam': 'night', 'pagi': 'morning',
    'senja': 'sunset', 'langit': 'sky', 'awan': 'clouds', 'burung': 'bird', 'ikan': 'fish', 'kucing': 'cat',
    'anjing': 'dog', 'gajah': 'elephant', 'harimau': 'tiger', 'singa': 'lion', 'monyet': 'monkey', 'ular': 'snake',
    'kupu-kupu': 'butterfly', 'lebah': 'bee', 'petani': 'farmer', 'pasar': 'market', 'makanan': 'food',
    'makan': 'eating', 'masak': 'cooking', 'anak': 'children', 'orang': 'people', 'wanita': 'woman', 'pria': 'man',
    'perang': 'war', 'tentara': 'soldier', 'sejarah': 'history', 'bom': 'bomb', 'pahlawan': 'hero',
    'bendera': 'flag', 'ekonomi': 'economy', 'uang': 'money', 'teknologi': 'technology', 'komputer': 'computer',
    'robot': 'robot', 'otak': 'brain', 'sains': 'science', 'ilmu': 'science', 'bumi': 'earth', 'planet': 'planet',
    'bintang': 'stars', 'gempa': 'earthquake', 'banjir': 'flood', 'badai': 'storm', 'salju': 'snow',
    'angin': 'wind', 'bunga': 'flower', 'pohon': 'tree', 'daun': 'leaves', 'hewan': 'animal', 'kuda': 'horse',
    'sapi': 'cow', 'ayam': 'chicken', 'kopi': 'coffee', 'teh': 'tea', 'rumah': 'house', 'gedung': 'building',
    'jembatan': 'bridge', 'sekolah': 'school', 'belajar': 'studying', 'dokter': 'doctor', 'olahraga': 'sports',
    'musik': 'music', 'menari': 'dancing', 'lari': 'running', 'berenang': 'swimming', 'berjalan': 'walking',
    'pabrik': 'factory', 'tambang': 'mining', 'minyak': 'oil', 'listrik': 'electricity', 'energi': 'energy',
    'surya': 'solar', 'angkasa': 'space', 'roket': 'rocket', 'astronot': 'astronaut', 'dinosaurus': 'dinosaur',
    'batu': 'rock', 'pasir': 'sand', 'gurun': 'desert', 'es': 'ice', 'kabut': 'fog', 'petir': 'lightning',
    'asap': 'smoke', 'sampah': 'garbage', 'polusi': 'pollution', 'lingkungan': 'environment', 'alam': 'nature',
    'lautan': 'ocean', 'ikan paus': 'whale', 'paus': 'whale', 'lumba-lumba': 'dolphin', 'terumbu karang': 'coral reef',
    'karang': 'coral', 'candi': 'temple', 'masjid': 'mosque', 'gereja': 'church', 'istana': 'palace',
    'pelabuhan': 'harbor', 'bandara': 'airport', 'stasiun': 'station', 'tangan': 'hands', 'mata': 'eye',
    'jantung': 'heart', 'darah': 'blood', 'tidur': 'sleeping', 'mimpi': 'dream', 'waktu': 'time', 'jam': 'clock',
    'peta': 'map', 'buku': 'book', 'menulis': 'writing', 'membaca': 'reading', 'kamera': 'camera', 'film': 'film'
  };

  const WORD_RE = /[\p{L}\p{N}][\p{L}\p{N}'-]*/gu;

  function tokenize(text) {
    return (String(text).toLowerCase().match(WORD_RE) || []);
  }

  /* ---------- Pemecah adegan ---------- */
  function countWords(s) { return tokenize(s).length; }

  function splitScenes(text, maxScenes) {
    maxScenes = maxScenes || 12;
    const clean = String(text || '').replace(/\r/g, '').trim();
    if (!clean) return { scenes: [], merged: false };

    // Mode kata kunci: tanpa tanda akhir kalimat, dipisah koma/titik koma/baris, tiap bagian pendek.
    const parts = clean.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
    const hasSentenceEnd = /[.!?…]/.test(clean);
    if (!hasSentenceEnd && parts.length > 1 && parts.every(p => countWords(p) <= 4)) {
      return { scenes: parts.slice(0, maxScenes), merged: parts.length > maxScenes, mode: 'keywords' };
    }

    // Mode narasi: pecah kalimat, gabung sampai >= 8 kata per adegan.
    const sentences = [];
    clean.split(/\n+/).forEach(par => {
      par.split(/(?<=[.!?…])\s+/).map(s => s.trim()).filter(Boolean).forEach(s => sentences.push(s));
    });
    let chunks = [];
    let buf = '';
    sentences.forEach(s => {
      buf = buf ? buf + ' ' + s : s;
      if (countWords(buf) >= 8) { chunks.push(buf); buf = ''; }
    });
    if (buf) {
      if (chunks.length) chunks[chunks.length - 1] += ' ' + buf; else chunks.push(buf);
    }
    let merged = false;
    if (chunks.length > maxScenes) {
      const group = Math.ceil(chunks.length / maxScenes);
      const out = [];
      for (let i = 0; i < chunks.length; i += group) out.push(chunks.slice(i, i + group).join(' '));
      chunks = out;
      merged = true;
    }
    return { scenes: chunks, merged, mode: 'narration' };
  }

  /* ---------- Kata kunci ---------- */
  function extractKeywords(sentence, max) {
    max = max || 4;
    const tokens = tokenize(sentence);
    const translated = [];
    const others = [];
    for (let i = 0; i < tokens.length; i++) {
      const bi = i + 1 < tokens.length ? tokens[i] + ' ' + tokens[i + 1] : null;
      if (bi && ID_EN[bi]) { translated.push(ID_EN[bi]); i++; continue; }
      const t = tokens[i];
      if (ID_EN[t]) { translated.push(ID_EN[t]); continue; }
      if (STOP.has(t) || t.length < 4 || /^\d+$/.test(t)) continue;
      others.push(t);
    }
    const seen = new Set();
    const out = [];
    translated.concat(others).forEach(k => { if (!seen.has(k)) { seen.add(k); out.push(k); } });
    return out.slice(0, max);
  }

  function buildQueries(keywords) {
    const k = keywords.filter(Boolean);
    const qs = [];
    if (k.length >= 2) qs.push(k[0] + ' ' + k[1]);
    if (k[0]) qs.push(k[0]);
    if (k[1]) qs.push(k[1]);
    if (k[2]) qs.push(k[2]);
    return Array.from(new Set(qs));
  }

  /* ---------- Util ---------- */
  function stripHtml(s) {
    return String(s || '').replace(/<[^>]*>/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').trim();
  }

  function licenseFromUrl(url) {
    if (!url) return null;
    const u = String(url);
    let m = u.match(/creativecommons\.org\/licenses\/([a-z-]+)\/([\d.]+)/i);
    if (m) return 'CC ' + m[1].toUpperCase() + ' ' + m[2];
    if (/creativecommons\.org\/publicdomain\/zero/i.test(u)) return 'CC0 1.0';
    if (/publicdomain\/mark/i.test(u)) return 'Public Domain';
    if (/publicdomain/i.test(u)) return 'Public Domain';
    return null;
  }

  function isNonCommercial(urlOrLabel) {
    return /licenses\/[a-z-]*nc|\bCC [A-Z-]*NC/i.test(String(urlOrLabel || ''));
  }

  function safeUrlPath(name) {
    return String(name).split('/').map(encodeURIComponent).join('/');
  }

  async function getJson(url, label) {
    let res;
    try {
      res = await fetch(url);
    } catch (e) {
      throw new Error(label + ': tidak bisa terhubung (jaringan atau diblokir browser).');
    }
    if (!res.ok) throw new Error(label + ': server membalas HTTP ' + res.status + '.');
    try {
      return await res.json();
    } catch (e) {
      throw new Error(label + ': balasan server bukan JSON yang valid.');
    }
  }

  /* ---------- Wikimedia Commons ---------- */
  async function searchCommons(query, limit) {
    limit = limit || 6;
    const p = new URLSearchParams({
      action: 'query', format: 'json', origin: '*', formatversion: '2',
      generator: 'search', gsrnamespace: '6', gsrsearch: query + ' filetype:video', gsrlimit: String(limit),
      prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: '480'
    });
    const data = await getJson('https://commons.wikimedia.org/w/api.php?' + p.toString(), 'Wikimedia Commons');
    if (data.error) throw new Error('Wikimedia Commons: ' + (data.error.info || data.error.code));
    const pages = (data.query && data.query.pages) || [];
    pages.sort((a, b) => (a.index || 0) - (b.index || 0));
    const out = [];
    pages.forEach(pg => {
      const ii = pg.imageinfo && pg.imageinfo[0];
      if (!ii || !/^video\//.test(ii.mime || '')) return;
      const em = ii.extmetadata || {};
      const val = k => (em[k] && em[k].value) || '';
      out.push({
        id: 'commons-' + pg.pageid,
        source: 'Wikimedia Commons',
        title: String(pg.title || '').replace(/^File:/, ''),
        previewUrl: ii.url,
        downloadUrl: ii.url,
        thumb: ii.thumburl || '',
        pageUrl: ii.descriptionurl || ('https://commons.wikimedia.org/wiki/' + encodeURIComponent(pg.title)),
        license: stripHtml(val('LicenseShortName')) || 'Lihat halaman sumber',
        licenseUrl: stripHtml(val('LicenseUrl')) || '',
        author: stripHtml(val('Artist')) || 'Tidak tercantum',
        size: ii.size || null,
        duration: ii.duration || null,
        mime: ii.mime
      });
    });
    return out;
  }

  /* ---------- Internet Archive ---------- */
  function pickArchiveFile(files) {
    const vids = (files || []).filter(f => /\.(mp4|webm|ogv)$/i.test(f.name || ''));
    if (!vids.length) return null;
    const rank = f => {
      if (/h\.264/i.test(f.format || '')) return 0;
      if (/\.mp4$/i.test(f.name)) return 1;
      if (/\.webm$/i.test(f.name)) return 2;
      return 3;
    };
    vids.sort((a, b) => rank(a) - rank(b) || (Number(a.size) || 0) - (Number(b.size) || 0));
    return vids[0];
  }

  async function searchArchive(query, limit, opts) {
    limit = limit || 6;
    const commercialOnly = !opts || opts.commercialOnly !== false;
    const terms = String(query).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (!terms) return [];
    const q = '(' + terms + ') AND mediatype:movies AND (licenseurl:*creativecommons* OR licenseurl:*publicdomain*)';
    const p = new URLSearchParams({ q: q, rows: String(limit * 3), page: '1', output: 'json' });
    ['identifier', 'title', 'creator', 'licenseurl'].forEach(f => p.append('fl[]', f));
    const data = await getJson('https://archive.org/advancedsearch.php?' + p.toString(), 'Internet Archive');
    const docs = (data.response && data.response.docs) || [];
    const eligible = docs.filter(d => {
      const lic = licenseFromUrl(d.licenseurl);
      if (!lic) return false;
      return !(commercialOnly && isNonCommercial(d.licenseurl));
    }).slice(0, limit);

    const results = await Promise.all(eligible.map(async d => {
      try {
        const meta = await getJson('https://archive.org/metadata/' + encodeURIComponent(d.identifier), 'Internet Archive metadata');
        const f = pickArchiveFile(meta.files);
        if (!f) return null;
        const url = 'https://archive.org/download/' + encodeURIComponent(d.identifier) + '/' + safeUrlPath(f.name);
        const creator = Array.isArray(d.creator) ? d.creator.join(', ') : d.creator;
        return {
          id: 'archive-' + d.identifier,
          source: 'Internet Archive',
          title: Array.isArray(d.title) ? d.title[0] : (d.title || d.identifier),
          previewUrl: url,
          downloadUrl: url,
          thumb: 'https://archive.org/services/img/' + encodeURIComponent(d.identifier),
          pageUrl: 'https://archive.org/details/' + encodeURIComponent(d.identifier),
          license: licenseFromUrl(d.licenseurl),
          licenseUrl: d.licenseurl,
          author: creator || 'Tidak tercantum',
          size: f.size ? Number(f.size) : null,
          duration: f.length ? Number(f.length) : null,
          mime: /\.mp4$/i.test(f.name) ? 'video/mp4' : /\.webm$/i.test(f.name) ? 'video/webm' : 'video/ogg'
        };
      } catch (e) {
        return null;
      }
    }));
    return results.filter(Boolean);
  }

  const api = {
    splitScenes, extractKeywords, buildQueries, tokenize,
    licenseFromUrl, isNonCommercial, stripHtml, pickArchiveFile,
    searchCommons, searchArchive
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IkoCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
