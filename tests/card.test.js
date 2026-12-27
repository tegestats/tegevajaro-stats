// テゲサポカード：試合の番号・集計・見せない項目・QR・文字の点検
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import qrcode from 'qrcode-generator';
import { cardData, loadGoods } from '../src/card/data.js';
import { PLAYERS } from '../src/lib/cardnames.js';
import { build } from '../tools/card_names.mjs';
import { makeQr } from '../src/card/qr.js';
import { newCard, freshKeys, pubOf, linkKey, reportNo, normalizeCard, publicView, snsView, qrBody, encodeQr, decodeQr, qrAlive, dayOf, dateOf, statsSince, titleKey, titleText, commonDays, makeFriend, matchTrade, normalizeFriend, friendKey, b32, unb32, sameOshi, SHOW, ERA_TITLES } from '../src/lib/cardcore.js';
import { readCsv } from '../src/lib/data.js';
import { MATCH_DAYS } from '../src/lib/carddays.js';
import { sign } from '../src/lib/cardsign.js';
import { checkName, checkBio, checkHinata } from '../src/lib/cardtext.js';

const FIX = JSON.parse(fs.readFileSync('tests/fixtures/card-v1.json', 'utf8'));   // テスト専用の鍵
const D = cardData(), { key: KEY, sk: SK, ln: LN } = FIX.card, PUB = pubOf(KEY), NOW = Date.UTC(2026, 11, 27, 3);
const card = o => { const r = normalizeCard({ ...newCard({ key: KEY, sk: SK, ln: LN }), name: 'テゲ太', ...o }, PLAYERS); assert.ok(r.ok, r.error); return r.value; };
const full = o => card({ oshi: { id: 1632475, no: 9 }, first: dayOf('2025-05-03'), m: [1587, 1594], ms: [1587, 1594], style: 1, goods: [1, 2], bio: '声出し担当です！', hp: { no: 777, back: 'TEGE', s: 2026 }, ...o });

test('2025-05-03 高知戦から第22節まで：75試合・44勝・128ゴール', () => {
  const d = dayOf('2025-05-03');
  assert.equal(D.matches.find(m => m.day === d).opp, '高知');
  assert.deepEqual(statsSince(D.matches, d, dayOf('2026-12-12')), { p: 75, w: 44, g: 128 });
});
test('試合の番号は日付で決まる：同じ日の試合はなく、試合が増えても変わらない', () => {
  assert.equal(new Set(D.matches.map(m => m.day)).size, D.matches.length);
  assert.equal(dayOf('2021-01-01'), 1);
  for (const x of ['2021-03-14', '2024-02-29', '2027-05-23']) assert.equal(dateOf(dayOf(x)), x);
});
test('見せない項目は、未入力とまったく同じ QR・同じ称号になる（交換用も SNS用も）', () => {
  const empty = { oshi: null, first: null, style: 0, goods: [], bio: '', hp: null }, body = (v, kind) => Buffer.from(qrBody(v, PUB, kind, NOW)).toString('hex');
  for (const k of SHOW) {
    const hidden = publicView(full({ show: { [k]: false } })), none = publicView({ ...full(), [k]: empty[k] });
    assert.deepEqual(hidden, none, k); assert.equal(body(hidden), body(none), k); assert.equal(titleKey(hidden), titleKey(none), k);
  }
  assert.equal(body(publicView(full({ ms: [] }))), body(publicView(full({ m: [], ms: [] }))));
  const all = publicView(full({ ms: [], show: Object.fromEntries(SHOW.map(k => [k, false])) }));
  assert.deepEqual(all, { name: 'テゲ太' });
  assert.deepEqual(snsView(full()), { name: 'テゲ太' });   // SNS用は、選ぶまで名前だけ
  assert.equal(body(snsView(full({ sns: { oshi: true } })), 'sns'), body(snsView(card({ oshi: full().oshi, sns: { oshi: true } })), 'sns'));
  const sns = snsView(full({ sns: { oshi: true, first: true, style: true, goods: true, bio: true, hp: true, ms: true } }));
  assert.ok(!('first' in sns) && !('ms' in sns) && !titleKey(sns).startsWith('e:'));
  const f = makeFriend(publicView(full({ show: { first: false } })), null, D.matches, NOW);
  assert.ok(!('stats' in f) && !('first' in f) && !f.title.startsWith('e:'));
});
test('QR：入れて読むと同じ中身。2021年より前からの人も。SNS用は期限なし', async () => {
  for (const c of [full(), card(), full({ first: 0 }), full({ name: 'Tege🌺', ms: [73, 1587], m: [73, 1587] }), full({ show: { oshi: false } })]) {
    const r = await decodeQr(await encodeQr(c, 'meet', NOW), PLAYERS);
    assert.ok(r.ok, r.why); assert.deepEqual(r.view, publicView(c)); assert.equal(r.pub, PUB); assert.equal(r.kind, 'meet');
    assert.ok(Math.abs(r.at - NOW) < 60000);
  }
  const c = full({ sns: { bio: true, oshi: true } }), r = await decodeQr(await encodeQr(c, 'sns'), PLAYERS);
  assert.equal(r.kind, 'sns'); assert.deepEqual(r.view, snsView(c));
  assert.deepEqual([...unb32(b32(Uint8Array.of(0, 255, 7, 128)))], [0, 255, 7, 128]);
});
test('版1の QR・カードはこれからも読める（この文字は変えない）', async () => {
  const r = await decodeQr(FIX.qr, PLAYERS);
  assert.ok(r.ok); assert.deepEqual(r.view, publicView(full()));
  assert.ok(normalizeCard(FIX.card, PLAYERS).ok);
});
test('署名：番号（公開鍵）だけをまねた QR、中身を変えた QR は使えない。秘密の鍵は QR に入らない', async () => {
  const mine = (await freshKeys()).key, evil = qrBody(publicView(card({ name: 'にせもの' })), PUB, 'meet', NOW);
  assert.equal((await decodeQr(b32([...evil, ...await sign(mine, evil)]), PLAYERS)).ok, false);           // 自分の鍵で署名
  const good = unb32(await encodeQr(full(), 'meet', NOW));
  assert.equal((await decodeQr(b32([...evil, ...good.slice(-64)]), PLAYERS)).ok, false);                   // 本物の署名を写す
  assert.equal((await decodeQr(b32([...evil, ...new Uint8Array(64)]), PLAYERS)).ok, false);
  const toSns = Uint8Array.from(good); toSns[1] = 2; assert.equal((await decodeQr(b32(toSns), PLAYERS)).ok, false);
  // 自分の鍵で正しく作ると「別の人」になり、本物とは違うしるしになる（上書きできない）
  const other = await decodeQr(await encodeQr({ ...card(), key: mine }, 'meet', NOW), PLAYERS);
  assert.ok(other.ok); assert.notEqual(await friendKey('me', other.pub), await friendKey('me', PUB));
  assert.ok(!Buffer.from(good).toString('hex').includes(Buffer.from(KEY.d, 'base64url').toString('hex')));
});
test('期限：出してから30分まで', () => {
  assert.ok(qrAlive(NOW, NOW + 30 * 60000)); assert.ok(!qrAlive(NOW, NOW + 31 * 60000)); assert.ok(!qrAlive(NOW + 3600e3, NOW));
});
test('壊れた QR・作りかえた QR で止まらない', async () => {
  const x = await encodeQr(full(), 'meet', NOW), no = async v => assert.equal((await decodeQr(v)).ok, false, String(v).slice(0, 20));
  for (const v of ['', 'x', null, x.slice(0, -4), x.slice(4), x + 'AAAA', 'A'.repeat(7000), 'あ'.repeat(50)]) await no(v);
  for (let i = 0; i < x.length - 1; i += 9) await no(x.slice(0, i) + (x[i] === 'Q' ? 'R' : 'Q') + x.slice(i + 1));
  // 正しく署名した QR でも、中身の点検で止まる・文字のままになる
  const evil = async v => { const b = qrBody(v, PUB, 'meet', NOW); return decodeQr(b32([...b, ...await sign(KEY, b)]), PLAYERS); };
  for (const v of [{ name: 'あ'.repeat(13) }, { name: 'テゲ', bio: 'い'.repeat(41) }, { name: 'テゲ', bio: 'https://evil.example' }, { name: '運営' }, { name: 'テゲ', hp: { no: 1000, back: '', s: 2026 } }]) assert.equal((await evil(v)).why, 'bad');
  assert.equal((await evil({ name: '<b>a</b>' })).view.name, '<b>a</b>');   // 文字として出す（HTML にしない）
});
test('名前・自己紹介・背ネームの点検', () => {
  for (const s of ['テゲ太', 'みやざき🌺', 'よしねこ', 'sunshine', 'shine', 'badminton部', '公式戦だいすき', '在日のテゲサポ', '大麻町から', '車いすテゲサポ', 'ゲイのテゲ太', '韓国から応援', 'grape', '2025年から', '橋本']) assert.ok(checkName(s, PLAYERS).ok, s);
  for (const s of ['', '　', '\u200b', 'あ'.repeat(13), 'a.com', 'x@y.jp', '09012345678', '０９０-1234-5678', '公式テゲ', '公式戦の公式', 'admin', 'Admin 1', 'テゲスタ!運営', 'ﾃｹﾞｽﾀ', '橋本啓吾', '橋本 啓吾♪', 'KeigoHashimoto'.slice(0, 12) + 'xx', '死 ね']) assert.ok(!checkName(s, PLAYERS).ok, s);
  assert.ok(checkBio('').ok); assert.ok(checkBio('2021-03-14 から見てます').ok); assert.ok(!checkBio('LINEは 090 1234 5678').ok);
  assert.deepEqual(checkHinata('１２', 'tege', PLAYERS).value, { no: 12, back: 'TEGE' });
  for (const [n, b] of [['0', ''], ['012', ''], ['1000', ''], ['', ''], ['1.5', ''], ['7', 'テゲ'], ['7', 'OFFICIAL'], ['7', 'FUCK'], ['7', 'A'.repeat(13)], ['9', 'HASHIMOTO'], ['50', 'K HASHIMOTO KEIGO'.slice(2, 14) + 'EIGO']]) assert.ok(!checkHinata(n, b, PLAYERS).ok, n + b);
  assert.ok(checkHinata('50', 'HASHIMOTO', PLAYERS).ok);
});
test('一緒だった試合：両方が見せるにした分だけ・勝ちから順・残すのは共通分だけ', () => {
  const M = [{ day: 10, gf: 0, ga: 1 }, { day: 20, gf: 2, ga: 0 }, { day: 30, gf: 1, ga: 1 }, { day: 40, gf: 3, ga: 1 }];
  assert.deepEqual(commonDays([10, 20, 30, 40], [10, 20, 30, 40, 50], M), [40, 20, 30, 10]);
  const me = publicView(card({ m: [10, 20], ms: [20] })), you = publicView(card({ m: [10, 20, 30], ms: [10, 20, 30] }));
  const f = makeFriend(you, me, M, NOW);
  assert.deepEqual(f.common, [20]); assert.ok(!('ms' in f)); assert.ok(!('pub' in f) && !('key' in f));
  assert.ok(!('common' in makeFriend(publicView(card()), me, M, NOW)));
  assert.deepEqual(normalizeFriend(f, PLAYERS).value, f);
});
test('おそろい：同じものだけ。隠したものは使わない', () => {
  const f = makeFriend(publicView(full({ goods: [1, 2] })), publicView(full({ goods: [2, 3] })), D.matches, NOW);
  assert.equal(f.sameOshi, true); assert.deepEqual(f.sameGoods, [2]);
  assert.ok(!('sameGoods' in makeFriend(publicView(full()), publicView(full({ show: { goods: false } })), D.matches, NOW)));
});
test('推しが同じ：両方が見せているときだけ。箱推しどうしも', () => {
  const a = publicView(full()), b = publicView(full({ show: { oshi: false } })), box = publicView(card({ oshi: { id: 0, no: 0 } }));
  assert.equal(sameOshi(a, a), true); assert.equal(sameOshi(a, b), false); assert.equal(sameOshi(b, b), false); assert.equal(sameOshi(box, box), true); assert.equal(sameOshi(a, box), false);
  assert.ok(!('sameOshi' in makeFriend(a, publicView(card()), D.matches, NOW)));
});
test('SNSで登録 → 会って交換：上書きするが、メモと登録した日は残る。あとからSNS用を読んでも変わらない', () => {
  const day = 86400e3, me = publicView(card({ m: [1587], ms: [1587] })), c = full({ sns: { bio: true } });
  const sns = { ...makeFriend(snsView(c), me, D.matches, NOW - 9 * day, { kind: 'sns' }), memo: 'メモ' };
  assert.equal(sns.via, 'sns'); assert.ok(!('common' in sns) && !('stats' in sns) && !('game' in sns));
  assert.deepEqual(normalizeFriend(sns, PLAYERS).value, sns);
  const met = makeFriend(publicView(c), me, D.matches, NOW, { before: sns });
  assert.ok(!('via' in met)); assert.equal(met.sday, sns.sday); assert.equal(met.memo, 'メモ'); assert.equal(met.day, sns.day + 9); assert.deepEqual(met.common, [1587]);
  assert.deepEqual(makeFriend(snsView(c), me, D.matches, NOW + day, { kind: 'sns', before: met }), met);
});
test('友達のしるし：同じ相手なら同じ、人が変わればちがう値', async () => {
  assert.equal(await friendKey('a', 'b'), await friendKey('a', 'b'));
  assert.notEqual(await friendKey('a', 'b'), await friendKey('c', 'b'));
});
test('古い版は読め、知らない新しい版・ちがう形は断る', () => {
  const { v, ...old } = full(); assert.ok(normalizeCard(old, PLAYERS).ok);
  for (const x of [null, [], 'a', { v: 99 }, { ...full(), key: { x: 'x' } }, { ...full(), sk: KEY }]) assert.equal(normalizeCard(x).ok, false);
  assert.ok(!('evil' in normalizeCard({ ...full(), evil: 1 }).value));
});
test('称号：どの時期にもあり、数や順位の言葉を使わない', () => {
  for (const t of Object.values(ERA_TITLES)) assert.doesNotMatch(t, /最|一番|上級|達人|ベテラン|新人|初心者/);
  assert.equal(titleText(titleKey({ first: dayOf('2028-03-01'), oshi: { id: 0 } })), '2027/28からの新しい風');
});
test('いちばん大きいカードでも、スマホで読める細かさ（交換なしで81マス以下・交換20件も入れて85マス以下）', async () => {
  const days = D.matches.filter(m => m.gf !== null).map(m => m.day);
  const c = full({ name: '宮'.repeat(12), bio: '崎'.repeat(40), link: true, m: days, ms: days, goods: Array.from({ length: 20 }, (_, i) => i < 12 ? i + 1 : 140 + i * 9), hp: { no: 999, back: 'ABCDEFGHIJKL', s: 2026 } });
  const T10 = n => [101, 102, 103, 145, 156, 171, 172, 145, 171, 101].map((g, i) => [g, 1600000 + i + n]), trade = { give: T10(0), want: T10(50), show: { trade: true } };
  const q = makeQr(qrcode, 'https://test-tegesta.pages.dev/card/#X', await encodeQr(c, 'meet', NOW)), size = async (o, kind) => makeQr(qrcode, 'https://test-tegesta.pages.dev/card/#X', await encodeQr(full({ ...c, ...o, sns: { oshi: true, style: true, goods: true, bio: true, hp: true } }), kind, NOW)).n;
  const mid = days.slice(-75);
  console.log(`  全${days.length}試合：${q.n}マス／75試合：${await size({ m: mid, ms: mid }, 'meet')}マス／自己紹介20文字：${await size({ bio: '崎'.repeat(20) }, 'meet')}マス／SNS用：${await size({}, 'sns')}マス／グッズの交換20件も：${await size(trade, 'meet')}マス／交換20件・75試合：${await size({ ...trade, m: mid, ms: mid }, 'meet')}マス／交換20件・自己紹介20文字・75試合：${await size({ ...trade, m: mid, ms: mid, bio: '崎'.repeat(20) }, 'meet')}マス／交換20件・試合なし：${await size({ ...trade, m: [], ms: [] }, 'meet')}マス`);
  assert.ok(q.n <= 81, String(q.n)); assert.ok(await size(trade, 'meet') <= 85);
});
test('選手名の一覧（cardnames.js）は profiles.csv と同じ：ちがうときは npm run card:names', () => {
  assert.equal(fs.readFileSync('src/lib/cardnames.js', 'utf8'), build());
});
test('推し「まだ決めていない」は、見せない人と同じ QR・同じ画面の材料になる', async () => {
  const none = publicView(card()), hide = publicView(card({ oshi: { id: 1632475, no: 9 }, show: { oshi: false } })), box = publicView(card({ oshi: { id: 0, no: 0 } }));
  assert.deepEqual(none, hide); assert.ok(!('oshi' in none)); assert.deepEqual(box.oshi, { id: 0, no: 0 }); assert.equal(titleKey(none), titleKey(hide));
  const f = makeFriend(none, box, D.matches, NOW); assert.ok(!('oshi' in f) && !('sameOshi' in f)); assert.deepEqual(normalizeFriend(f, PLAYERS).value, f);
});
test('SNS用QR は別の鍵。「私だとわかるようにする」を選んだときだけ、つながる', async () => {
  const get = async (c, k) => decodeQr(await encodeQr(c, k, NOW), PLAYERS), off = full(), on = full({ link: true });
  const [m0, s0, m1, s1] = [await get(off, 'meet'), await get(off, 'sns'), await get(on, 'meet'), await get(on, 'sns')];
  assert.notEqual(m0.pub, s0.pub); assert.equal(s0.pub, pubOf(SK)); assert.notEqual(await reportNo(m0.pub), await reportNo(s0.pub));
  assert.equal(m0.link, ''); assert.equal(s0.link, ''); assert.equal(await linkKey('me', s0.link), '');
  assert.ok(s1.link); assert.equal(m1.link, s1.link); assert.notEqual(await linkKey('me', m1.link), await linkKey('you', m1.link));
  // 選んでいない人の2つの QR には、同じ値（鍵・ln・ハッシュ）が1つも入らない
  const raw = async (c, k) => Buffer.from(unb32(await encodeQr(c, k, NOW))).toString('hex'); assert.ok(!(await raw(off, 'meet')).includes(LN) && !(await raw(off, 'sns')).includes(PUB));
  assert.ok(!(await raw(on, 'sns')).includes(PUB) && !(await raw(on, 'sns')).includes(LN));
  // ほかの人の「つながる手がかり」を写しても、会ったときの本人にはなれない
  const evil = { ...card({ name: 'にせ', link: true }), ...(await freshKeys()), ln: LN }; assert.notEqual((await get(evil, 'meet')).link, m1.link);
});
test('自己紹介の例に、声かけをさそうものを入れない。例はどれも使える', () => {
  const o = JSON.parse(fs.readFileSync('src/card/options.json', 'utf8')); for (const b of o.bios) { assert.ok(checkBio(b).ok); assert.doesNotMatch(b, /声をかけ/); }
  for (const l of [o.styles, o.goods]) assert.equal(new Set(l.map(x => x.id)).size, l.length);
});
test('試合の日の一覧（carddays.js）に、これからの日程が入っている：ないときは npm run card:names', () => {
  const s = new Set(MATCH_DAYS); for (const f of readCsv('fixtures')) if (f.date >= '2026-12-01') assert.ok(s.has(f.date), f.date);
});
test('画面・サーバーの文は、どれも英語がある（src/card/dict.json）', async () => {
  const { missing } = await import('../tools/card_i18n.mjs'); assert.deepEqual(missing(), []);
});
test('本番のビルドには入らない：ページ・メニュー・英語の辞書・接続先', async () => {
  const run = env => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
    const { SITE } = await import('./src/config/site.js'); const { default: cfg, cardPages } = await import('./astro.config.mjs'); const nav = await import('./src/config/nav.js'); const { i18nData } = await import('./src/lib/i18n-data.js');
    const added = []; for (const i of cfg.integrations.flat()) if (i.name === 'card-pages') await i.hooks['astro:config:setup']({ injectRoute: r => added.push(r.pattern) });
    console.log(JSON.stringify({ test: SITE.test, api: SITE.cardApi, added, menu: JSON.stringify(nav).includes('/card'), csp: JSON.stringify(cfg.security).includes('card'), dict: 'テゲサポカード' in i18nData().dict }))`], { env: { ...process.env, PUBLIC_TEGESTA_TEST: '', ...env }, encoding: 'utf8' }));
  assert.deepEqual(run({}), { test: false, api: '', added: [], menu: false, csp: false, dict: false });
  const t = run({ PUBLIC_TEGESTA_TEST: '1' }); assert.equal(t.added.length, 2); assert.ok(t.csp && t.dict && t.test);
});

const GOODS = loadGoods(), OPT = JSON.parse(fs.readFileSync('src/card/options.json', 'utf8'));
test('グッズの一覧：番号は使い回さない・消さない。出典はクラブのお知らせとストアだけ。写真・値段は入れない', () => {
  const ids = JSON.parse(fs.readFileSync('tests/fixtures/goods-ids.json', 'utf8')), rows = readCsv('goods'), by = new Map(rows.map(g => [g.id, g.name])), top = Math.max(...Object.keys(ids).map(Number));
  for (const [id, name] of Object.entries(ids)) assert.equal(by.get(id), name, `番号${id}を消した・別のものにした`);
  for (const g of rows) {
    assert.ok(ids[g.id] || Number(g.id) > top, `番号${g.id}：新しいものは、いちばん大きい番号の次から`); assert.match(g.checked, /^20\d\d-\d\d-\d\d$/); assert.ok(['yes', 'no', ''].includes(g.choose) && ['yes', 'no', ''].includes(g.by_player));
    assert.match(g.url, /^https:\/\/(web\.archive\.org\/web\/\d+\/https:\/\/)?www\.tegevajaro\.com\/(news|shop)\//); assert.doesNotMatch(Object.values(g).join(), /[¥￥]|\d円|ガチャ/); assert.match(g.season, /^(20\d\d(\/\d\d)?)?$/);
    if (g.players) for (const p of g.players.split(';')) assert.match(p, /^\d{4,8}:\S/);
  }
  assert.equal(by.size, rows.length); for (const o of OPT.goods) assert.ok(o.off && !by.has(String(o.id)), '前の仮の番号と重ならない');
  assert.deepEqual(GOODS.filter(g => g.blind && !g.ready).map(g => g.season), ['2024', '2024', '2024']);
});
test('グッズ：前の仮の一覧で作ったカードと QR も読める。新しい番号（255より上も）も入る', async () => {
  assert.deepEqual((await decodeQr(FIX.qr, PLAYERS)).view.goods, [1, 2]); assert.deepEqual(normalizeCard(FIX.card, PLAYERS).value.goods, FIX.card.goods);
  const c = full({ goods: [2, 101, 181, 300, 65535] }); assert.deepEqual((await decodeQr(await encodeQr(c, 'meet', NOW), PLAYERS)).view.goods, [2, 101, 181, 300, 65535]);
});
const G = 145, H2 = 171, [A, B, C] = [1632475, 1629686, 1640621];
test('交換：同じ商品でおたがいに合ったときだけ both。相手がゆずれるだけなら gets。相手がさがしているだけなら何も返さない', () => {
  const me = { give: [[G, A]], want: [[G, B], [H2, C]] };
  assert.deepEqual(matchTrade(me, { give: [[G, B]], want: [[G, A]] }), { both: [{ g: G, out: [A], in: [B] }], gets: [] });
  assert.deepEqual(matchTrade(me, { give: [[H2, C]], want: [[G, A]] }), { both: [], gets: [[H2, C]] });   // 商品がちがう
  for (const t of [{ want: [[G, A]] }, { give: [[G, C]], want: [[G, B]] }, {}, null]) assert.deepEqual(matchTrade(me, t), { both: [], gets: [] });
});
test('交換：はじめは見せない。見せないと未入力と同じ QR。SNS用QR・友達のカードには入らない。それぞれ10件まで', async () => {
  const t = { give: [[G, A]], want: [[H2, B], [156, 0]] }, off = full(t), on = full({ ...t, show: { trade: true } }), hex = v => Buffer.from(qrBody(v, PUB, 'meet', NOW)).toString('hex');
  assert.equal(newCard().show.trade, false); assert.equal(hex(publicView(off)), hex(publicView(full()))); assert.ok(!('give' in publicView(off)));
  const r = await decodeQr(await encodeQr(on, 'meet', NOW), PLAYERS); assert.deepEqual(r.view, publicView(on)); assert.deepEqual(r.view.want, [[156, 0], [H2, B]]);
  const s = full({ ...t, show: { trade: true }, sns: { trade: true, goods: true } }); assert.ok(!('give' in snsView(s)) && !('want' in (await decodeQr(await encodeQr(s, 'sns'), PLAYERS)).view));
  const f = makeFriend(r.view, publicView(on), D.matches, NOW); assert.doesNotMatch(JSON.stringify(f), /give|want|1629686/); assert.doesNotMatch(JSON.stringify(normalizeFriend({ ...f, ...t }, PLAYERS).value), /give|want/);
  const many = Array.from({ length: 15 }, (_, i) => [G, 1000 + i]); assert.equal(full({ give: many }).give.length, 10); assert.deepEqual(full({ give: [[G, A]], want: [[G, A], ['x', 1], [0, 1]] }).want, []);
});
test('グッズの交換のことば：使わない言葉・お金や連絡先の欄がない', () => {
  const m = fs.readFileSync('src/card/main.js', 'utf8'), all = m + fs.readFileSync('src/card/safety.astro', 'utf8') + fs.readFileSync('src/data/goods.csv', 'utf8');
  assert.doesNotMatch(all, /いらない|ハズレ|はずれ|余り|ガチャ/); assert.doesNotMatch(m.slice(m.indexOf('// ---- グッズの交換'), m.indexOf('/** 行った試合：')), /値段|郵送|円|金額|type: 'text'/);
});
