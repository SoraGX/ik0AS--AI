/* Uji logika core.js dengan Node (jalankan: node test.js).
 * fetch DIGANTI data tiruan berformat sama dengan respons API asli, hanya untuk pengujian.
 * Ini TIDAK menguji koneksi nyata ke Wikimedia/Internet Archive. */
const assert = require('assert');
const C = require('./core.js');
let n = 0;
const ok = (name, fn) => Promise.resolve().then(fn).then(() => { n++; console.log('ok  -', name); });

const commonsFixture = {
  query: { pages: [
    { pageid: 2, index: 2, title: 'File:Waves 2.webm', imageinfo: [{ url: 'https://upload.wikimedia.org/a/Waves_2.webm', thumburl: 'https://upload.wikimedia.org/t/2.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Waves_2.webm', mime: 'video/webm', size: 5000000, duration: 12.4, extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' }, Artist: { value: '<a href="//x">Budi &amp; Ani</a>' } } }] },
    { pageid: 1, index: 1, title: 'File:Sea.ogv', imageinfo: [{ url: 'https://upload.wikimedia.org/a/Sea.ogv', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Sea.ogv', mime: 'video/ogg', size: 100, extmetadata: {} }] },
    { pageid: 3, index: 3, title: 'File:Photo.jpg', imageinfo: [{ url: 'x', mime: 'image/jpeg', extmetadata: {} }] }
  ] }
};
const archiveSearch = { response: { docs: [
  { identifier: 'vid_pd', title: 'Old Sea', creator: ['Arsip'], licenseurl: 'https://creativecommons.org/publicdomain/mark/1.0/' },
  { identifier: 'vid_nc', title: 'NC clip', licenseurl: 'https://creativecommons.org/licenses/by-nc/4.0/' },
  { identifier: 'vid_none', title: 'No license' },
  { identifier: 'vid_nofile', title: 'No video file', licenseurl: 'https://creativecommons.org/licenses/by/4.0/' }
] } };
const archiveMeta = {
  vid_pd: { files: [{ name: 'a.ogv', format: 'Ogg Video', size: '900' }, { name: 'sub dir/a.mp4', format: 'h.264', size: '1234', length: '33.5' }] },
  vid_nofile: { files: [{ name: 'a.txt' }] }
};

function mockFetch(map) {
  global.fetch = async url => {
    for (const k of Object.keys(map)) if (url.includes(k)) {
      const v = map[k];
      if (v instanceof Error) throw v;
      return { ok: v.status ? v.status < 400 : true, status: v.status || 200, json: async () => v.body };
    }
    throw new Error('URL tak terduga: ' + url);
  };
}

(async () => {
  await ok('splitScenes: narasi dipecah dan digabung >= 8 kata', () => {
    const r = C.splitScenes('Ombak menghantam pantai saat matahari terbenam. Para nelayan menarik jaring di atas perahu kecil. Burung camar terbang.');
    assert.strictEqual(r.mode, 'narration');
    assert.ok(r.scenes.length >= 1 && r.scenes.length <= 3);
    assert.ok(r.scenes.join(' ').includes('Burung camar'));
  });
  await ok('splitScenes: mode kata kunci', () => {
    const r = C.splitScenes('laut, hutan, kereta api');
    assert.deepStrictEqual(r.scenes, ['laut', 'hutan', 'kereta api']);
  });
  await ok('splitScenes: kosong', () => assert.deepStrictEqual(C.splitScenes('  ').scenes, []));
  await ok('splitScenes: batas 12 adegan', () => {
    const t = Array.from({ length: 40 }, (_, i) => 'Ini kalimat nomor ' + i + ' tentang gunung dan laut yang panjang sekali.').join(' ');
    const r = C.splitScenes(t, 12);
    assert.ok(r.scenes.length <= 12 && r.merged);
  });
  await ok('extractKeywords: Indonesia -> Inggris', () => {
    const k = C.extractKeywords('Ombak menghantam pantai saat matahari terbenam');
    assert.ok(k.includes('waves') && k.includes('beach') && k.includes('sun'), k.join());
  });
  await ok('extractKeywords: frasa dua kata dan English', () => {
    assert.strictEqual(C.extractKeywords('gunung berapi meletus')[0], 'volcano');
    assert.ok(C.extractKeywords('A busy street in Tokyo at night').includes('tokyo'));
  });
  await ok('buildQueries', () => {
    assert.deepStrictEqual(C.buildQueries(['waves', 'beach', 'sun']), ['waves beach', 'waves', 'beach', 'sun']);
    assert.deepStrictEqual(C.buildQueries([]), []);
  });
  await ok('licenseFromUrl / NC', () => {
    assert.strictEqual(C.licenseFromUrl('https://creativecommons.org/licenses/by-sa/4.0/'), 'CC BY-SA 4.0');
    assert.strictEqual(C.licenseFromUrl('https://creativecommons.org/publicdomain/zero/1.0/'), 'CC0 1.0');
    assert.strictEqual(C.licenseFromUrl('http://example.com'), null);
    assert.ok(C.isNonCommercial('https://creativecommons.org/licenses/by-nc-sa/3.0/'));
    assert.ok(!C.isNonCommercial('https://creativecommons.org/licenses/by-sa/4.0/'));
  });
  await ok('searchCommons: hanya video, urut relevansi, metadata dibersihkan', async () => {
    mockFetch({ 'commons.wikimedia.org': { body: commonsFixture } });
    const r = await C.searchCommons('sea', 6);
    assert.strictEqual(r.length, 2);
    assert.strictEqual(r[0].title, 'Sea.ogv');
    assert.strictEqual(r[1].author, 'Budi & Ani');
    assert.strictEqual(r[1].license, 'CC BY-SA 4.0');
    assert.strictEqual(r[1].duration, 12.4);
  });
  await ok('searchCommons: HTTP error -> pesan jelas', async () => {
    mockFetch({ 'commons.wikimedia.org': { status: 503, body: {} } });
    await assert.rejects(C.searchCommons('sea'), /HTTP 503/);
  });
  await ok('searchCommons: jaringan gagal -> pesan jelas', async () => {
    mockFetch({ 'commons.wikimedia.org': new Error('boom') });
    await assert.rejects(C.searchCommons('sea'), /tidak bisa terhubung/);
  });
  await ok('searchCommons: hasil kosong -> array kosong (tidak mengarang)', async () => {
    mockFetch({ 'commons.wikimedia.org': { body: { batchcomplete: true } } });
    assert.deepStrictEqual(await C.searchCommons('zzzz'), []);
  });
  await ok('searchArchive: filter lisensi, NC, file video; url unduhan benar', async () => {
    mockFetch({
      'advancedsearch.php': { body: archiveSearch },
      '/metadata/vid_pd': { body: archiveMeta.vid_pd },
      '/metadata/vid_nofile': { body: archiveMeta.vid_nofile }
    });
    const r = await C.searchArchive('sea', 6, { commercialOnly: true });
    assert.strictEqual(r.length, 1);
    assert.strictEqual(r[0].license, 'Public Domain');
    assert.strictEqual(r[0].downloadUrl, 'https://archive.org/download/vid_pd/sub%20dir/a.mp4');
    assert.strictEqual(r[0].size, 1234);
  });
  await ok('searchArchive: commercialOnly=false menyertakan NC (jika ada file)', async () => {
    mockFetch({
      'advancedsearch.php': { body: archiveSearch },
      '/metadata/vid_pd': { body: archiveMeta.vid_pd },
      '/metadata/vid_nc': { body: archiveMeta.vid_pd },
      '/metadata/vid_nofile': { body: archiveMeta.vid_nofile }
    });
    const r = await C.searchArchive('sea', 6, { commercialOnly: false });
    assert.deepStrictEqual(r.map(x => x.id).sort(), ['archive-vid_nc', 'archive-vid_pd']);
  });
  await ok('searchArchive: query hanya simbol -> kosong tanpa fetch', async () => {
    global.fetch = async () => { throw new Error('tidak boleh dipanggil'); };
    assert.deepStrictEqual(await C.searchArchive('!!!'), []);
  });
  console.log('\n' + n + ' pengujian lulus.');
})().catch(e => { console.error('GAGAL:', e); process.exit(1); });
