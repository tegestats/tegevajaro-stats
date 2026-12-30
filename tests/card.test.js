// テゲサポカード：試合の番号・集計・見せない項目・QR・文字の点検
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import qrcode from 'qrcode-generator';
import { cardData } from '../src/card/data.js';
import { PLAYERS } from '../src/lib/cardnames.js';
import { build } from '../tools/card_names.mjs';
import jsQRmod from 'jsqr';
import { cardQr } from '../src/card/camera.js';
import { GLOW_LINES, glowOf, toNext, foilOf, sparksOf, rimOf, sparkColors } from '../src/card/glow.js';
import { FRIEND_MAX as FRIENDS } from '../src/lib/cardcore.js';
import { makeQr, fitQr, QR_CELLS } from '../src/card/qr.js';
import { makePen, readPen, slimPen, penBytes, bytesPen, penPaths, PEN_POINTS, PEN_W, PEN_H } from '../src/lib/cardpen.js';
import { newCard, freshKeys, pubOf, reportNo, normalizeCard, publicView, qrBody, encodeQr, decodeQr, qrAlive, dayOf, dateOf, makeFriend, normalizeFriend, friendKey, b32, unb32, sameOshi, metOf, SHOW } from '../src/lib/cardcore.js';
import { readCsv } from '../src/lib/data.js';
import { MATCH_DAYS } from '../src/lib/carddays.js';
import { sign } from '../src/lib/cardsign.js';
import { checkName, checkBio, checkStyle, checkSns, snsUrl, checkWeb, webUrl, webHost, sortLink, WEB_MAX } from '../src/lib/cardtext.js';

const FIX = JSON.parse(fs.readFileSync('tests/fixtures/card-v1.json', 'utf8'));   // テスト専用の鍵
const D = cardData(), { key: KEY } = FIX.card, PUB = pubOf(KEY), NOW = Date.UTC(2026, 11, 27, 3);
const card = o => { const r = normalizeCard({ ...newCard({ key: KEY }), show: {}, name: 'テゲ太', ...o }, PLAYERS); assert.ok(r.ok, r.error); return r.value; };   // show が空＝全部見せる
const full = o => card({ oshi: { id: 1632475, no: 9 }, style: 1, bio: '声出し担当です！', ...o });

test('試合の番号は日付で決まる：同じ日の試合はなく、試合が増えても変わらない', () => {
  assert.equal(new Set(D.matches.map(m => m.day)).size, D.matches.length);
  assert.equal(dayOf('2021-01-01'), 1);
  for (const x of ['2021-03-14', '2024-02-29', '2027-05-23']) assert.equal(dateOf(dayOf(x)), x);
});
test('見せない項目は、未入力とまったく同じ QR になる', () => {
  const empty = { oshi: null, style: 0, bio: '', acc: null }, body = v => Buffer.from(qrBody(v, PUB, NOW)).toString('hex');
  for (const k of SHOW) {
    const all = o => full({ acc: { x: 'tege_test', ig: 'tege.test', web: 'https://example.com/' }, ...o });
    const hidden = publicView(all({ show: { [k]: false } })), none = publicView({ ...all(), [k]: empty[k] });
    assert.deepEqual(hidden, none, k); assert.equal(body(hidden), body(none), k);
  }
  const all = publicView(full({ show: Object.fromEntries(SHOW.map(k => [k, false])) }));
  assert.deepEqual(all, { name: 'テゲ太' });
});
test('QR：入れて読むと同じ中身', async () => {
  for (const c of [full(), card(), full({ name: 'Tege🌺' }), full({ show: { oshi: false } })]) {
    const r = await decodeQr(await encodeQr(c, NOW), PLAYERS);
    assert.ok(r.ok, r.why); assert.deepEqual(r.view, publicView(c)); assert.equal(r.pub, PUB);
    assert.ok(Math.abs(r.at - NOW) < 60000);
  }
  assert.deepEqual([...unb32(b32(Uint8Array.of(0, 255, 7, 128)))], [0, 255, 7, 128]);
});
test('版1の QR・カードはこれからも読める（この文字は変えない）', async () => {
  const r = await decodeQr(FIX.qr, PLAYERS);
  assert.ok(r.ok); assert.deepEqual(r.view, publicView(full()));
  assert.ok(normalizeCard(FIX.card, PLAYERS).ok);
});
test('署名：番号（公開鍵）だけをまねた QR、中身を変えた QR は使えない。秘密の鍵は QR に入らない', async () => {
  const mine = (await freshKeys()).key, evil = qrBody(publicView(card({ name: 'にせもの' })), PUB, NOW);
  assert.equal((await decodeQr(b32([...evil, ...await sign(mine, evil)]), PLAYERS)).ok, false);           // 自分の鍵で署名
  const good = unb32(await encodeQr(full(), NOW));
  assert.equal((await decodeQr(b32([...evil, ...good.slice(-64)]), PLAYERS)).ok, false);                   // 本物の署名を写す
  assert.equal((await decodeQr(b32([...evil, ...new Uint8Array(64)]), PLAYERS)).ok, false);
  const toSns = Uint8Array.from(good); toSns[1] = 2; assert.equal((await decodeQr(b32(toSns), PLAYERS)).ok, false);
  // 自分の鍵で正しく作ると「別の人」になり、本物とは違うしるしになる（上書きできない）
  const other = await decodeQr(await encodeQr({ ...card(), key: mine }, NOW), PLAYERS);
  assert.ok(other.ok); assert.notEqual(await friendKey('me', other.pub), await friendKey('me', PUB));
  assert.ok(!Buffer.from(good).toString('hex').includes(Buffer.from(KEY.d, 'base64url').toString('hex')));
});
test('期限：QR は最長2分。画面から消える直前（1分）に読んでも、開くまでに1分の余裕がある', async () => {
  assert.ok(qrAlive(NOW, NOW + 119e3)); assert.ok(!qrAlive(NOW, NOW + 120e3)); assert.ok(!qrAlive(NOW + 3600e3, NOW));
  const last = NOW + 59e3, { at } = await decodeQr(await encodeQr(full(), last), PLAYERS); assert.equal(at, NOW); assert.ok(qrAlive(at, last + 60e3)); assert.ok(!qrAlive(at, last + 61e3));
});
test('壊れた QR・作りかえた QR で止まらない', async () => {
  const x = await encodeQr(full(), NOW), no = async v => assert.equal((await decodeQr(v)).ok, false, String(v).slice(0, 20));
  for (const v of ['', 'x', null, x.slice(0, -4), x.slice(4), x + 'AAAA', 'A'.repeat(7000), 'あ'.repeat(50)]) await no(v);
  for (let i = 0; i < x.length - 1; i += 9) await no(x.slice(0, i) + (x[i] === 'Q' ? 'R' : 'Q') + x.slice(i + 1));
  // 正しく署名した QR でも、中身の点検で止まる・文字のままになる
  const evil = async v => { const b = qrBody(v, PUB, NOW); return decodeQr(b32([...b, ...await sign(KEY, b)]), PLAYERS); };
  for (const v of [{ name: 'あ'.repeat(13) }, { name: 'テゲ', bio: 'い'.repeat(41) }, { name: 'テゲ', bio: 'https://evil.example' }, { name: 'テゲ', style: 'う'.repeat(16) }, { name: 'テゲ', style: 'www.example.com' }, { name: '運営' }]) assert.equal((await evil(v)).why, 'bad');
  assert.equal((await evil({ name: '<b>a</b>' })).view.name, '<b>a</b>');   // 文字として出す（HTML にしない）
});
test('応援スタイル：自分の言葉でも書ける。QR でも同じ文字で届き、称号は次のもの（推し）になる', async () => {
  const c = full({ style: '太鼓に合わせて応援', first: null }), r = await decodeQr(await encodeQr(c, NOW), PLAYERS);
  assert.equal(r.view.style, '太鼓に合わせて応援');
  assert.equal((await decodeQr(await encodeQr(full({ style: 2 }), NOW), PLAYERS)).view.style, 2);
  assert.equal(normalizeCard({ ...c, style: '  ' }, PLAYERS).value.style, 0); assert.equal(normalizeCard({ ...c, style: 300 }, PLAYERS).value.style, 0);
  assert.ok(checkStyle('あ'.repeat(15)).ok); assert.ok(!checkStyle('あ'.repeat(16)).ok); assert.ok(!checkStyle('死ね').ok); assert.ok(!checkStyle('090 1234 5678').ok);
  assert.ok(!normalizeCard({ ...c, style: 'https://evil.example' }, PLAYERS).ok);
});
test('名前・自己紹介の点検', () => {
  for (const s of ['テゲ太', 'みやざき🌺', 'よしねこ', 'sunshine', 'shine', 'badminton部', '公式戦だいすき', '在日のテゲサポ', '大麻町から', '車いすテゲサポ', 'ゲイのテゲ太', '韓国から応援', 'grape', '2025年から', '橋本']) assert.ok(checkName(s, PLAYERS).ok, s);
  for (const s of ['', '　', '\u200b', 'あ'.repeat(13), 'a.com', 'x@y.jp', '09012345678', '０９０-1234-5678', '公式テゲ', '公式戦の公式', 'admin', 'Admin 1', 'テゲスタ!運営', 'ﾃｹﾞｽﾀ', '橋本啓吾', '橋本 啓吾♪', 'KeigoHashimoto'.slice(0, 12) + 'xx', '死 ね']) assert.ok(!checkName(s, PLAYERS).ok, s);
  assert.ok(checkBio('').ok); assert.ok(checkBio('2021-03-14 から見てます').ok); assert.ok(!checkBio('LINEは 090 1234 5678').ok);
});
test('推しが同じ：両方が見せているときだけ。箱推しどうしも', () => {
  const a = publicView(full()), b = publicView(full({ show: { oshi: false } })), box = publicView(card({ oshi: { id: 0, no: 0 } }));
  assert.equal(sameOshi(a, a), true); assert.equal(sameOshi(a, b), false); assert.equal(sameOshi(b, b), false); assert.equal(sameOshi(box, box), true); assert.equal(sameOshi(a, box), false);
  assert.ok(!('sameOshi' in makeFriend(a, publicView(card()), D.matches, NOW)));
});
test('もう一度交換する：新しい中身に置きかわり、メモは残る', () => {
  const me = publicView(card()), old = { ...makeFriend(publicView(full({ bio: 'まえ' })), me, D.matches, NOW - 9 * 86400e3), memo: 'メモ' }, f = makeFriend(publicView(full({ bio: 'あと' })), me, D.matches, NOW, { before: old });
  assert.equal(f.memo, 'メモ'); assert.equal(f.bio, 'あと'); assert.equal(f.day, old.day + 9);
});
test('また会ったとき：日が変わると回数がふえ、はじめて会った日は残る。同じ日はふえない', () => {
  const v = publicView(full()), at = n => NOW + n * 86400e3, a = makeFriend(v, null, D.matches, NOW); assert.ok(!('met' in a) && !('first' in a));
  const same = makeFriend(v, null, D.matches, NOW, { before: a }); assert.ok(!('met' in same));
  const b = makeFriend(v, null, D.matches, at(3), { before: a }), c = makeFriend(v, null, D.matches, at(9), { before: b });
  assert.deepEqual([b.met, b.first, c.met, c.first, c.day], [2, a.day, 3, a.day, a.day + 9]);
  assert.deepEqual(metOf(c, c.day), { met: 3, first: a.day }); assert.deepEqual(metOf(c, a.day), {});   // 時計がもどっていたら、つじつまの合わない日は残さない
  assert.deepEqual(normalizeFriend(c, PLAYERS).value, c);
  for (const x of [{ met: 1 }, { met: '3' }, { met: 1e9 }, { first: c.day }, { first: 0 }]) { const r = normalizeFriend({ ...c, ...x }, PLAYERS).value; assert.ok(!('met' in r) && !('first' in r)); }
});
test('友達のしるし：同じ相手なら同じ、人が変わればちがう値', async () => {
  assert.equal(await friendKey('a', 'b'), await friendKey('a', 'b'));
  assert.notEqual(await friendKey('a', 'b'), await friendKey('c', 'b'));
});
test('古い版は読め、知らない新しい版・ちがう形は断る', () => {
  const { v, ...old } = full(); assert.ok(normalizeCard(old, PLAYERS).ok);
  for (const x of [null, [], 'a', { v: 99 }, { ...full(), key: { x: 'x' } }]) assert.equal(normalizeCard(x).ok, false);
  assert.ok(!('evil' in normalizeCard({ ...full(), evil: 1 }).value));
});
test('いちばん大きいカードでも、スマホで読める細かさ（81マス以下）', async () => {
  const c = full({ name: '宮'.repeat(12), bio: '崎'.repeat(40), style: '応'.repeat(15), acc: { x: 'W'.repeat(15), ig: 'w'.repeat(30), web: 'https://example.com/'.padEnd(WEB_MAX, 'a') } });
  const q = makeQr(qrcode, 'https://test-tegesta.pages.dev/card/#X', await encodeQr(c, NOW));
  console.log(`  サインなしで全部：${q.n}マス`); assert.ok(q.n <= QR_CELLS, String(q.n));
});
test('ひなたプレーヤーの番号はやめた：前のカード・QR・交換したカードに入っていても、そこだけ飛ばして読める', async () => {
  const hp = { no: 777, back: 'TEGE', s: 2026 }, c = normalizeCard({ ...full(), hp, hpAsk: 2026, show: { ...full().show, hp: true } }, PLAYERS);
  assert.ok(FIX.card.hp); assert.deepEqual(c.value, full()); assert.ok(!('hp' in publicView({ ...full(), hp }))); assert.ok(!('hp' in normalizeFriend({ ...makeFriend(publicView(full()), null, D.matches, NOW), hp }, PLAYERS).value));
  const body = Uint8Array.from([...qrBody(publicView(full()), PUB, NOW), 6, 7, 3, 9, 26, 84, 69, 71, 69]), r = await decodeQr(b32([...body, ...await sign(KEY, body)]), PLAYERS);
  assert.ok(r.ok); assert.deepEqual(r.view, publicView(full()));
});
test('はじめての試合・行った試合・称号はやめた：前のカードとQRに入っていても、そこだけ飛ばして読める', async () => {
  const GONE = ['first', 'm', 'ms', 'mAsk', 'mDef', 'skip', 'title', 'stats', 'common'], old = { first: 1584, m: [1587], ms: [1587], mAsk: true, mDef: true, skip: ['m'], title: 'e:2025', stats: { p: 1, w: 1, g: 1 }, common: [1587] };
  const c = normalizeCard({ ...full(), ...old }, PLAYERS); assert.ok(c.ok); assert.deepEqual(c.value, full()); assert.deepEqual(publicView({ ...full(), ...old }), publicView(full()));
  assert.ok(FIX.card.first && FIX.card.m.length); for (const k of GONE) assert.ok(!(k in normalizeCard(FIX.card, PLAYERS).value), k);
  // 前の版が作った QR（2＝はじめての試合、7＝見せる試合）
  const body = Uint8Array.from([...qrBody(publicView(full()), PUB, NOW), 2, 2, 6, 48, 7, 3, 0xf0, 0x63, 0x30]), r = await decodeQr(b32([...body, ...await sign(KEY, body)]), PLAYERS);
  assert.ok(r.ok); assert.deepEqual(r.view, publicView(full()));
  const f = makeFriend(r.view, null, D.matches, NOW); assert.deepEqual(normalizeFriend({ ...f, ...old }, PLAYERS).value, f); for (const k of GONE) assert.ok(!(k in f), k);
});
test('選手名の一覧（cardnames.js）は profiles.csv と同じ：ちがうときは npm run card:names', () => {
  assert.equal(fs.readFileSync('src/lib/cardnames.js', 'utf8'), build());
});
test('推し「まだ決めていない」は、見せない人と同じ QR・同じ画面の材料になる', async () => {
  const none = publicView(card()), hide = publicView(card({ oshi: { id: 1632475, no: 9 }, show: { oshi: false } })), box = publicView(card({ oshi: { id: 0, no: 0 } }));
  assert.deepEqual(none, hide); assert.ok(!('oshi' in none)); assert.deepEqual(box.oshi, { id: 0, no: 0 });
  const f = makeFriend(none, box, D.matches, NOW); assert.ok(!('oshi' in f) && !('sameOshi' in f)); assert.deepEqual(normalizeFriend(f, PLAYERS).value, f);
});
test('SNS用QR はやめた：前の SNS用QR は「もう使えない」とわかる。前のカードの鍵や設定は捨てる', async () => {
  const b = [...unb32(await encodeQr(full(), NOW))]; b[1] = 2; assert.deepEqual(await decodeQr(b32(b), PLAYERS), { ok: false, why: 'old' });
  assert.ok(FIX.card.sk); for (const k of ['sk', 'ln', 'link', 'sns']) assert.ok(!(k in normalizeCard(FIX.card, PLAYERS).value), k);
  assert.equal(normalizeFriend({ ...makeFriend(publicView(full()), null, D.matches, NOW), via: 'sns' }, PLAYERS).ok, false);   // 会った人としては残さない
  const m = fs.readFileSync('src/card/main.js', 'utf8'); assert.doesNotMatch(m.slice(m.indexOf('// ---- 画像でポスト'), m.indexOf('// ---- 設定')), /encodeQr|makeQr/);   // ポスト用の画像に QR を入れない
});
test('自己紹介の例に、声かけをさそうものを入れない。例はどれも使える', () => {
  const o = JSON.parse(fs.readFileSync('src/card/options.json', 'utf8')); for (const b of o.bios) { assert.ok(checkBio(b).ok); assert.doesNotMatch(b, /声をかけ/); }
  for (const l of [o.styles]) assert.equal(new Set(l.map(x => x.id)).size, l.length);
  for (const l of [o.styles.filter(x => !x.off).map(x => x.name), o.bios]) assert.equal(new Set(l).size, 30);
  for (const x of o.styles) { const r = checkStyle(x.name); assert.ok(r.ok, x.name); assert.equal(r.value, x.name); }
  assert.equal(new Set(o.bios.map(b => checkBio(b).value)).size, 30);
});
test('試合の日の一覧（carddays.js）に、これからの日程が入っている：ないときは npm run card:names', () => {
  const s = new Set(MATCH_DAYS); for (const f of readCsv('fixtures')) if (f.date >= '2026-12-01') assert.ok(s.has(f.date), f.date);
});
test('画面・サーバーの文は、どれも英語がある（src/card/dict.json）', async () => {
  const { missing } = await import('../tools/card_i18n.mjs'); assert.deepEqual(missing(), []);
});
test('本番とテスト用サイトで、受付（データベース）を分ける。本番に「テスト用」の欄を出さない', async () => {
  const run = env => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
    const { SITE } = await import('./src/config/site.js'); const { default: cfg } = await import('./astro.config.mjs'); const { NAV } = await import('./src/config/nav.js'); const { i18nData } = await import('./src/lib/i18n-data.js');
    const added = []; for (const i of cfg.integrations.flat()) if (i.name === 'card-pages') await i.hooks['astro:config:setup']({ injectRoute: r => added.push(r.pattern) });
    const csp = JSON.stringify(cfg.security);
    console.log(JSON.stringify({ test: SITE.test, api: SITE.cardApi, added, menu: NAV.some(n => n.id === 'card'), csp: csp.includes(new URL(SITE.cardApi).origin), mixed: /test-tegesta/.test(csp), dict: 'テゲサポカード' in i18nData().dict }))`], { env: { ...process.env, PUBLIC_TEGESTA_TEST: '', PUBLIC_CARD_API: '', ...env }, encoding: 'utf8' }));
  const pages = ['/card', '/card/safety', '/card/sw.js', '/card/guide'], same = { added: pages, menu: true, csp: true, dict: true };
  assert.deepEqual(run({}), { test: false, api: 'https://tegesta-card.tegestats.workers.dev/api/card/', mixed: false, ...same });
  assert.deepEqual(run({ PUBLIC_TEGESTA_TEST: '1' }), { test: true, api: 'https://test-tegesta-card.tegestats.workers.dev/api/card/', mixed: true, ...same });
  assert.match(fs.readFileSync('src/card/main.js', 'utf8'), /D\.test && demoPanel\(\)/); assert.match(fs.readFileSync('src/card/card.astro', 'utf8'), /test: SITE\.test/);
  const toml = fs.readFileSync('worker-card/wrangler.toml', 'utf8'), prod = toml.slice(toml.indexOf('[env.production]'));
  assert.match(prod, /ALLOWED_ORIGIN = "https:\/\/tegestats\.com"/); assert.doesNotMatch(prod, /TEST_MODE|localhost|test-tegesta/);
  assert.notEqual(prod.match(/database_id = "([^"]+)"/)[1], toml.slice(0, toml.indexOf('[env.production]')).match(/database_id = "([^"]+)"/)[1]);
});

test('グッズはやめた：前のカードとQRは、グッズだけ飛ばして読める。画面・説明にも残っていない', async () => {
  const r = await decodeQr(FIX.qr, PLAYERS); assert.ok(r.ok && r.view.name); assert.ok(!('goods' in r.view));
  const c = normalizeCard(FIX.card, PLAYERS); assert.ok(c.ok && FIX.card.goods.length); assert.ok(!('goods' in c.value));
  // 前の版が作った QR（10＝グッズ、11＝グッズの交換）
  const body = [...qrBody(publicView(full()), PUB, NOW), 10, 2, 101, 1, 11, 6, 0, 145, 16, 24, 233, 59], old = await decodeQr(b32([...body, ...await sign(full().key, Uint8Array.from(body))]), PLAYERS);
  assert.ok(old.ok); assert.deepEqual(old.view, publicView(full()));
  const f = normalizeFriend({ ...makeFriend(old.view, null, D.matches, NOW), goods: [1], sameGoods: [1] }, PLAYERS).value; assert.ok(!('goods' in f) && !('sameGoods' in f));
  for (const x of ['src/card/view.js', 'src/card/safety.astro', 'src/card/options.json', 'src/card/dict.json']) assert.doesNotMatch(fs.readFileSync(x, 'utf8'), /グッズ|ゆずれる|さがしてる/, x);
});
test('スマホの傾き：立てて持っても急に飛ばず、右・手前に傾けると同じ向きに動く', async () => {
  const { lean } = await import('../src/card/shine.js'), near = (a, b, d) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) < d), `${a} / ${b}`);
  near(lean(45, 0), [0, 45], 0.01); assert.ok(lean(45, 20)[0] > 10); assert.ok(lean(45, -20)[0] < -10); assert.ok(lean(60, 0)[1] > lean(30, 0)[1]);
  near(lean(89, 1), lean(91, 1), 3);   // まっすぐ立てた前後
});
test('X・Instagram：名前でも URL でも入れられる。行き先はこの2つのサイトの、人のページだけ', () => {
  const ok = (k, v, want) => assert.deepEqual(checkSns(k, v), { ok: true, value: want }, v), ng = (k, v) => { assert.equal(checkSns(k, v).ok, false, v); assert.equal(snsUrl(k, v), '', v); };
  ok('x', '', ''); ok('x', '@Tege_Test', 'Tege_Test'); ok('x', '＠Tege_Test', 'Tege_Test'); ok('x', 'https://x.com/Tege_Test?s=21', 'Tege_Test'); ok('x', 'twitter.com/@Tege_Test/', 'Tege_Test');
  ok('ig', '@Tege.Test', 'tege.test'); ok('ig', 'https://www.instagram.com/tege.test/?igsh=abc', 'tege.test');
  for (const v of ['a'.repeat(16), 'テゲ', 'a b', 'a.b', 'https://instagram.com/tege', 'https://evil.com/tege', 'https://x.com.evil.com/tege', 'https://evil.com/x.com/tege', 'x.com/logout', 'x.com/intent/post', 'intent', '../a', 'a/../b', 'a?b', 'a#b', 'javascript:alert(1)', '"><b>']) ng('x', v);
  for (const v of ['a'.repeat(31), '.a', 'a.', 'a..b', 'accounts', 'p', 'https://x.com/tege', 'https://www.instagram.com/p/abc/', 'https://www.instagram.com/reel/abc/', 'a/b']) ng('ig', v);
  assert.equal(snsUrl('x', 'Tege_Test'), 'https://x.com/Tege_Test'); assert.equal(snsUrl('ig', 'tege.test'), 'https://www.instagram.com/tege.test/'); assert.equal(snsUrl('constructor', 'a'), ''); assert.equal(snsUrl('x', ''), '');
});
test('X・Instagram：QR で届き、交換したカードにも残る。おかしな名前の QR は断る', async () => {
  const acc = { x: 'Tege_Test', ig: 'tege.test' }, r = await decodeQr(await encodeQr(full({ acc }), NOW), PLAYERS);
  assert.deepEqual(r.view.acc, acc); assert.deepEqual(normalizeFriend(makeFriend(r.view, null, D.matches, NOW), PLAYERS).value.acc, acc);
  assert.deepEqual((await decodeQr(await encodeQr(full({ acc: { ig: 'tege' } }), NOW), PLAYERS)).view.acc, { ig: 'tege' });
  assert.equal(card().acc, null); assert.ok(!('acc' in publicView(card())));
  const b = qrBody({ name: 'テゲ', acc: { x: 'intent/post?text=a' } }, PUB, NOW); assert.equal((await decodeQr(b32([...b, ...await sign(KEY, b)]), PLAYERS)).ok, false);
});
test('Webサイト：https のふつうの URL を1つだけ。あぶない形・行き先のわからない短縮URL・連絡先は断る', () => {
  const ok = (v, want) => { assert.deepEqual(checkWeb(v), { ok: true, value: want }, v); assert.deepEqual(checkWeb(want), { ok: true, value: want }); };
  ok('', ''); ok('example.com', 'https://example.com/'); ok('http://Example.com/Blog', 'https://example.com/Blog'); ok(' https://note.com/tege ', 'https://note.com/tege');
  ok('https://youtu.be/abc123?si=XYZ', 'https://youtu.be/abc123'); ok('https://www.youtube.com/watch?v=abc&feature=share&utm_source=x#t=1', 'https://www.youtube.com/watch?v=abc'); ok('https://www.youtube.com/@宮崎', 'https://www.youtube.com/@%E5%AE%AE%E5%B4%8E');
  ok('https://tegestats.com/', 'https://tegestats.com/'); ok('https://www.tegevajaro.com/', 'https://www.tegevajaro.com/');
  for (const v of ['テゲ', '@tege', 'javascript:alert(1)', 'data:text/html,a', 'ftp://example.com/', 'tel:0985', 'https://user:pw@example.com/', 'https://x.com@evil.com/', 'https://example.com:8443/', 'https://127.0.0.1/', 'https://[::1]/', 'https://2130706433/', 'http://localhost/', 'https://a.local/', 'https://テゲ.com/', 'https://xn--80ak6aa92e.com/', 'https://exa mple.com/', 'https:\\\\evil.com', 'https://example.com/a.apk', 'https://example.com/p.mobileconfig',
    'https://bit.ly/abc', 'https://t.co/abc', 'https://amzn.to/abc', 'https://line.me/ti/p/abc', 'https://lin.ee/abc', 'https://discord.gg/abc', 'https://tegestats.com.evil.com/', 'https://tegestats-login.com/', 'https://tegevajaro.net/', 'https://example.com/fuck', 'https://example.com/' + 'a'.repeat(WEB_MAX)]) { assert.equal(checkWeb(v).ok, false, v); assert.equal(webUrl(v), '', v); }
  assert.equal(webHost('https://www.youtube.com/@a'), 'youtube.com'); assert.equal(webHost('x'), '');
});
test('コピーしたリンクの貼り付け：X・Instagram・Webサイトを見分けて、合う欄の形にする', () => {
  const ok = (t, k, value) => assert.deepEqual(sortLink(t), { ok: true, k, value }, t);
  ok('https://x.com/Tege_Test?s=21&t=abc', 'x', 'Tege_Test'); ok('https://twitter.com/Tege_Test', 'x', 'Tege_Test'); ok('https://mobile.twitter.com/Tege_Test', 'x', 'Tege_Test');
  ok('https://www.instagram.com/tege.test?igsh=abc&utm_source=qr', 'ig', 'tege.test'); ok('Instagramでテゲ太をフォローしよう！ https://www.instagram.com/tege.test/ です', 'ig', 'tege.test');
  ok('https://youtube.com/@tege?si=abc', 'web', 'https://youtube.com/@tege'); ok('note.com/tege', 'web', 'https://note.com/tege'); ok('ブログ「https://example.com/a」、見てね', 'web', 'https://example.com/a');
  for (const t of ['', null, 'こんにちは', '@tege', 'https://x.com/', 'https://x.com/home', 'https://www.instagram.com/p/abc/', 'https://bit.ly/abc', 'https://line.me/ti/p/abc', 'javascript:alert(1)', 'https://x.com.evil.com:99/tege']) { const r = sortLink(t); assert.equal(r.ok, false, String(t)); assert.ok(r.error); }
});
test('Webサイト：QR で届き、交換したカードにも残る。あぶない URL の QR は断る。開く前に行き先を見せる', async () => {
  const acc = { x: 'Tege_Test', web: 'https://note.com/tege' }, r = await decodeQr(await encodeQr(full({ acc }), NOW), PLAYERS);
  assert.deepEqual(r.view.acc, acc); assert.deepEqual(normalizeFriend(makeFriend(r.view, null, D.matches, NOW), PLAYERS).value.acc, acc);
  for (const web of ['https://bit.ly/abc', 'https://a@evil.com/', 'https://evil.com:99/']) { const b = qrBody({ name: 'テゲ', acc: { web } }, PUB, NOW); assert.equal((await decodeQr(b32([...b, ...await sign(KEY, b)]), PLAYERS)).ok, false, web); }
  const m = fs.readFileSync('src/card/main.js', 'utf8'); assert.match(m, /open: link === true && webUrl\(/);   // 相手のカードは、行き先を見せてから開く
  assert.match(m, /href: link === 'own' \? webUrl\(/);   // 自分のカードだけ、そのまま開く
  assert.match(m, /webDialog = url => dialog\([\s\S]{0,900}rel: 'noopener noreferrer/);
});
// サインらしい線：輪を続けて書いた線・下線・点
const PEN = (() => {
  const a = [], b = [];
  for (let t = 0; t <= 1; t += 0.004) a.push([20 + t * 260 + 22 * Math.sin(t * 38), 80 + 50 * Math.cos(t * 38) * (1 - 0.5 * t) + 18 * Math.sin(t * 9)]);
  for (let t = 0; t <= 1; t += 0.02) b.push([30 + t * 270, 150 - 20 * t + 8 * Math.sin(t * 5)]);
  return makePen([a, b, [[40, 10], [41, 10]]]);
})();
test('サイン：どんな線でも小さな文字になり、同じ線に戻る。おかしな文字は読まない', () => {
  assert.equal(readPen(PEN).length, 3); assert.equal(bytesPen(penBytes(PEN)), PEN);
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 300; i++) {
    const p = makePen(Array.from({ length: 1 + Math.floor(rnd() * 32) }, () => Array.from({ length: 1 + Math.floor(rnd() * 60) }, () => [rnd() * 300, rnd() * 180]))), l = readPen(p);
    assert.ok(l && l.flat().length <= PEN_POINTS && p.length <= 400); assert.equal(bytesPen(penBytes(p)), p);
    assert.ok(l.flat().every(([x, y]) => x >= 0 && y >= 0 && x < PEN_W && y < PEN_H));
  }
  assert.equal(makePen([]), ''); assert.equal(makePen([[[5, 5]]]), '');
  for (const v of ['', 'A', '<svg>', PEN + 'A', PEN.slice(0, -4), 'x'.repeat(500), null, {}, 5]) assert.equal(readPen(v), null, String(v));
  assert.ok(penPaths(readPen(PEN)).every(d => /^[MCh\d .-]+$/.test(d)));
  assert.equal(normalizeCard({ ...newCard({ key: KEY }), name: 'テゲ太', sign: 'こわれた' }, PLAYERS).ok, false);
});
test('サイン：QR で届き、交換したカードにも残る。見せないときは入らない', async () => {
  const c = full({ sign: PEN }), r = await decodeQr(await encodeQr(c, NOW), PLAYERS);
  assert.equal(r.view.sign, PEN); assert.equal(normalizeFriend(makeFriend(r.view, null, D.matches, NOW), PLAYERS).value.sign, PEN);
  const off = full({ sign: PEN, show: { ...c.show, sign: false } }); assert.ok(!('sign' in publicView(off)));
  assert.deepEqual(qrBody(publicView(off), PUB, NOW), qrBody(publicView(full()), PUB, NOW));
});
test('サイン：項目が多いカードでも、QR は81マス以下のまま。入りきらないときは線を減らす', async () => {
  const long = full({ sign: PEN, bio: 'あ'.repeat(20), style: 'い'.repeat(15), acc: { x: 'a'.repeat(15), ig: 'b'.repeat(30) } }), web = { ...long, acc: { ...long.acc, web: 'https://www.youtube.com/@miyazaki-supporter-channel' } }, max = { ...long, bio: 'あ'.repeat(40), acc: { ...long.acc, web: 'https://example.com/'.padEnd(WEB_MAX, 'a') } };
  for (const [n, c] of [['Webサイトも', web], ['ぜんぶ上限', max], ['ふつう', full({ sign: PEN })], ['いちばん多い', long]]) {
    const q = await fitQr(qrcode, 'https://test-tegesta.pages.dev/card/#X', pen => encodeQr(c, NOW, pen));
    console.log(`  サイン入り ${n}：${q.n}マス・${q.signed ? 'サインあり' : 'サインなし'}`); assert.ok(q.n <= QR_CELLS, String(q.n));
  }
  assert.ok(readPen(slimPen(PEN, 35)).flat().length <= 35);
});
test('クイズの結果は、カードにもポスト用の画像にも出さない', () => {
  assert.ok(!('quiz' in D)); for (const f of ['main', 'view', 'data']) assert.ok(!/quiz/i.test(fs.readFileSync(`src/card/${f}.js`, 'utf8')), f);
});
test('X・Instagram は、はじめは「見せない」。ほかの項目は「見せる」', async () => {
  assert.deepEqual(SHOW.filter(k => newCard().show[k] === false), ['acc']);
  const c = { ...newCard({ key: KEY }), name: 'テゲ太', acc: { x: 'tege' } }; assert.ok(!('acc' in publicView(normalizeCard(c, PLAYERS).value)));
  assert.match(fs.readFileSync('src/card/main.js', 'utf8'), /k !== 'acc' \|\| !!S\.card\.acc/);   // 前からあるカードでも、はじめて入れるときは印なしから
});
test('通報の確認：相手に見える項目は、サインと X・Instagram・Webサイトもふくめて全部見られる', async () => {
  const src = fs.readFileSync('tools/card_admin.mjs', 'utf8'); for (const k of ['name', ...SHOW]) assert.ok(src.includes(`'$.${k}`), k); assert.ok(src.includes("'$.acc.web'"));
  assert.doesNotMatch(src, /\$\.key|\$\.memo|card_friends/);
  const { penText } = await import('../tools/pen_text.mjs'), t = penText(PEN); assert.ok(t.split('\n').length > 3); assert.match(t, /^[\u2800-\u28ff\n]+$/); assert.equal(penText('こわれた'), '');
});

test('カードの光：1人で変わり、1000人まで10段階で、区切りの人数ちょうどで進む', () => {
  assert.equal(GLOW_LINES.length, 10); assert.equal(GLOW_LINES[0], 1); assert.equal(GLOW_LINES.at(-1), 1000); assert.ok(FRIENDS > 1000);
  assert.equal(glowOf(0), 0); assert.equal(foilOf(0), null); assert.equal(toNext(0), 1);
  GLOW_LINES.forEach((n, i) => { assert.equal(glowOf(n), i + 1); assert.equal(glowOf(n - 1), i); assert.equal(toNext(n - 1), 1); assert.equal(foilOf(i + 1).length, 5); });
  assert.equal(toNext(FRIENDS), 0); assert.equal(glowOf(FRIENDS), 10);
  // どの段階にもピンクが入り、緑はない。となりの段階とは、はじめの2色がちがう（変わったことがわかるように）
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  GLOW_LINES.forEach((_, i) => { const f = foilOf(i + 1), all = [...f, ...sparkColors(i + 1)]; assert.ok(f.some(c => { const [r, g, b] = rgb(c); return r > 200 && b > g; })); for (const c of all) { const [r, g, b] = rgb(c); assert.ok(!(g > r && g > b), c); } if (i) assert.notEqual(f[0] + f[1], foilOf(i)[0] + foilOf(i)[1]); });
  assert.deepEqual(sparksOf(0), []); for (let i = 1; i <= 10; i++) { assert.ok(sparksOf(i).length > sparksOf(i - 1).length); assert.ok(rimOf(i).length >= rimOf(i - 1).length); }
  for (const f of ['src/styles/cardface.css', 'src/card/view.js', 'src/card/shine.js', 'src/card/guideart.js']) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /#(8FDCFF|C3B1FF|B8F3E1|B49CFF|6CCBF5|5B7BFF|1FD1B0|6FA8DC|6CC0A0)/i, f);
});

test('カメラ：交換用のQRだけを受けつけ、映像は送らない・残さない', () => {
  const page = 'https://tegestats.com/card/', x = 'X' + 'A'.repeat(200);
  assert.equal(cardQr(page + '#' + x, page), 'A'.repeat(200)); assert.equal(cardQr('https://tegestats.com/card#' + x, page), 'A'.repeat(200));
  for (const t of ['', 'こんにちは', 'https://example.com/card/#' + x, 'http://tegestats.com/card/#' + x, 'https://tegestats.com/quiz/#' + x, page + '#M' + 'A'.repeat(43), page + '#D' + 'A'.repeat(43), page + '#X<b>', 'javascript:alert(1)#' + x]) assert.equal(cardQr(t, page), '', t);
  assert.ok(!/fetch|sendBeacon|toBlob|toDataURL|localStorage|MediaRecorder/.test(fs.readFileSync('src/card/camera.js', 'utf8')));
});
const qrDots = q => { const on = new Set(); for (const [, x, y, w] of q.d.matchAll(/M(\d+) (\d+)h(\d+)/g)) for (let i = 0; i < +w; i++) on.add(`${+x - 4 + i},${+y - 4}`); return (x, y) => on.has(`${x},${y}`); };
test('カメラ：いちばん細かいQR（サインと全部の項目）も、部品で読める', async () => {
  const jsQR = jsQRmod.default || jsQRmod, v = normalizeCard({ ...newCard(await freshKeys()), name: 'ながいなまえのてげさぽ', style: 'あいうえおかきくけこさしすせそ', bio: '宮崎で生まれて大阪で働いています。アウェイで会ったら声をかけてください', acc: { x: 'tegefuku', ig: 'tegefuku' }, show: { acc: true }, warned: true,
    sign: makePen([Array.from({ length: 110 }, (_, i) => [i * 2 % 150, (i * 37) % 90])]) }).value;
  const url = 'https://test-tegesta.pages.dev/card/#X', q = await fitQr(qrcode, url, pen => encodeQr(v, Date.now(), pen)); assert.ok(q.n > 60, String(q.n));
  const k = 7, w = (q.n + 16) * k, img = new Uint8ClampedArray(w * w * 4).fill(255), on = qrDots(q);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) if (on(Math.floor(x / k) - 8, Math.floor(y / k) - 8)) img.set([20, 20, 20], (y * w + x) * 4);
  const r = jsQR(img, w, w, { inversionAttempts: 'dontInvert' }); assert.ok(r?.data.startsWith(url)); assert.equal((await decodeQr(cardQr(r.data, 'https://test-tegesta.pages.dev/card/'), PLAYERS)).ok, true);
});

test('推しのジャーロくん・大熊監督：保存・QR・友達で同じ形のまま通り、選手や箱推しと混ざらない', async () => {
  const { OTHERS, indexCard, findCards, NO_FILTER } = await import('../src/lib/cardfind.js'), box = publicView(card({ oshi: { id: 0, no: 0 } }));
  const ids = [0, ...OTHERS.map(p => p.id), ...D.players.map(p => p.id).filter(Boolean)]; assert.equal(new Set(ids).size, ids.length);
  const views = OTHERS.map(p => publicView(card({ oshi: { id: p.id, no: p.no } })));
  OTHERS.forEach((p, i) => { assert.deepEqual(views[i].oshi, { id: p.id, no: 0 }); assert.ok(!makeFriend(views[i], box, D.matches, NOW).sameOshi); assert.equal(makeFriend(views[i], views[i], D.matches, NOW).sameOshi, true); });
  assert.equal(new Set([box, ...views].map(v => Buffer.from(qrBody(v, PUB, NOW)).toString('hex'))).size, OTHERS.length + 1);
  const list = [...views, box].map((f, i) => indexCard(String(i), { ...f, day: 1 }, { player: id => OTHERS.find(p => p.id === id), match: () => null, style: () => '' }));
  const find = q => findCards(list, { ...NO_FILTER, q }).map(x => x.k);
  assert.deepEqual(find('ジャーロ'), ['0']); assert.deepEqual(find('大熊'), ['1']); assert.deepEqual(find('かんとく'), ['1']); assert.deepEqual(find('大熊裕司'), ['1']); assert.deepEqual(find('大熊監督'), ['1']); assert.ok(list.every(x => x.no === null));
});
