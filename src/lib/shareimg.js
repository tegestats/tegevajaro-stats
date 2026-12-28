// X のリンクカードの画像（1200×630。cardTree・postCardTree）を、ビルドのときに作る
// 縦長の shareTree は、前の「画像でポスト」用（いまは使っていない）：（1080×1440・縦長 3:4。X のスマホのタイムラインで切れずに出るいちばん縦長の形）をビルド時に作る。注目トピック・ランキングの1件ずつ
// 中身はページのポスト用カードと同じ（見出し・大きな数字・補足・応援）。画像だけ広まっても出どころがわかるよう、
// 下の帯に「テゲスタ！ テゲバのスタッツ・非公式サポーターサイト・時点・データ元」を入れる。写真・エンブレムは使わない
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import satori from 'satori';
import { loadDefaultJapaneseParser } from 'budoux';
import { Resvg } from '@resvg/resvg-js';
import { SITE } from '../config/site.js';
import { ICONS } from './meta.js';
import { LAB_CREDIT } from './util.js';

const W = 1080,
  H = 1440,
  PAD = 72;
const C = {
  bg: '#FFF1F8',
  ink: '#E62E8B',
  fg: '#3A3236',
  muted: '#7A6E73',
  line: '#F3D3E3',
  brand: '#E62E8B',
  gold: '#F5C451',
};
const FONT_DIR = path.resolve(process.cwd(), 'src/assets/fonts');
let fonts;
// 字体（画像だけで使う。どれも SIL Open Font License）
//   日本語：Noto Sans JP（Black。小さな文字は Bold）／数字：Anton（太く細長い、スポーツの見出しのような数字）
//   英字ラベル（RANKING・TOPIC）：Saira Semi Condensed Black
const ff = n => fs.readFileSync(path.join(FONT_DIR, n));
const loadFonts = () =>
  (fonts ||= [
    { name: 'Jp', data: ff('NotoSansJP-Bold.subset.ttf'), weight: 700, style: 'normal' },
    { name: 'Jp', data: ff('NotoSansJP-Black.subset.ttf'), weight: 900, style: 'normal' },
    { name: 'Num', data: ff('Anton-Regular.ttf'), weight: 900, style: 'normal' },
    { name: 'SairaLabel', data: ff('SairaSemiCondensed-Black.ttf'), weight: 900, style: 'normal' },
  ]);
// 数字の入る文字：数字・英字は Anton、日本語は Noto Sans JP（字ごとに足りない方へ回る）
const NUM = 'Num, Jp';
// 大きな数字の文字の大きさ：Anton の数字・英字は細いので 0.53 字ぶん、日本語は 1 字ぶんで数え、1行に収める
// 数字を目立たせる：数字（と % ・ , . + など）は大きく、単位や漢字（勝・分・本・人など）は小さく。下の線でそろえる
const UNIT = 0.5; // 単位の大きさ（数字に対して）
const NUM_RE = /([+＋−-]?\d[\d,.]*%?)/;
const numParts = t =>
  String(t)
    .split(NUM_RE)
    .filter(Boolean)
    .map(p => ({ t: p, num: NUM_RE.test(p) && /\d/.test(p) }));
// 「90分あたり5.1本」のような「〜あたり」の前は、条件なので小さいまま
const numEl = (text, size, color, unitColor = color) => {
  const m = String(text).match(/^(.*あたり)(.+)$/);
  const pre = m ? [{ t: m[1], num: false }] : [];
  const parts = [...pre, ...numParts(m ? m[2] : text)];
  return h(
    'div',
    {
      display: 'flex',
      alignItems: 'baseline',
      whiteSpace: 'nowrap',
      fontFamily: NUM,
      fontWeight: 900,
      color,
      lineHeight: 1,
    },
    ...parts.map(p =>
      h(
        'div',
        {
          display: 'flex',
          fontSize: p.num ? size : Math.round(size * UNIT),
          color: p.num ? color : unitColor,
          marginLeft: p.num ? 0 : 2,
        },
        p.t,
      ),
    ),
  );
};
// 大きな数字の文字の大きさ：数字は 0.53 字ぶん、単位（日本語）は UNIT 字ぶんで数え、1行に収める
const numWidth = t =>
  numParts(t).reduce(
    (a, p) => a + [...p.t].reduce((b, c) => b + (p.num ? 0.53 : (c.codePointAt(0) > 0xff ? 1 : 0.53) * UNIT), 0),
    0,
  );
const h = (type, style, ...children) => ({
  type,
  props: { style, children: children.flat().filter(c => c !== null && c !== undefined && c !== false && c !== '') },
});
const img = (src, width, height, style = {}) => ({ type: 'img', props: { src, width, height, style } });
const svgUri = s => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
const iconUri = (name, color) =>
  svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.sparkle}</svg>`,
  );
let logo;
const logoUri = () =>
  (logo ||= svgUri(fs.readFileSync(path.resolve(process.cwd(), 'public/logo-tegesta.svg'), 'utf8')));
// 文字数で大きさを変える（全角1・半角0.62で数える見積もり。字の幅を実際に測ってはいないので、少し余裕を見る）
const len = s => [...String(s || '')].reduce((n, c) => n + (c.codePointAt(0) > 0xff ? 1 : 0.62), 0);
const fit = (s, width, max, min) => Math.max(min, Math.min(max, Math.floor((width * 0.92) / Math.max(1, len(s)))));

/** データ元の表記 */
export const creditOf = item =>
  item.kind === 'y'
    ? item.credit || []
    : item.src === 'Football LAB'
      ? ['データ：Football LAB', '©DataStadium Inc.']
      : item.src
        ? ['データ：Jリーグ公式']
        : ['データ：Jリーグ公式・Football LAB', '©DataStadium Inc.'];

// 名前（2人組の「＆」は細く小さく。名前の途中で改行しない）
const nameEl = (name, size, color, weight = 900) =>
  h(
    'div',
    { display: 'flex', alignItems: 'baseline', fontSize: size, fontWeight: weight, color },
    ...String(name)
      .split('＆')
      .flatMap((p, i) => [
        i > 0 &&
          h(
            'div',
            { display: 'flex', fontSize: Math.round(size * 0.7), fontWeight: 700, color: C.muted, margin: '0 6px' },
            '＆',
          ),
        h('div', { display: 'flex' }, p),
      ]),
  );
// 文を文節（BudouX：Google の日本語の改行位置の判定。Apache-2.0）と「／・」のあとで区切り、区切りの中では改行しない
// （「試合|は」「テゲ|バ」のような変な場所で改行しない）。日付・節・数字の前後の空白でも区切る（選手名の姓と名のあいだでは区切らない）
const budoux = loadDefaultJapaneseParser();
const chunkCache = new Map();
const chunks = text => {
  const t = String(text);
  if (!chunkCache.has(t))
    chunkCache.set(
      t,
      t
        .split(/(?<=[／・])/)
        .flatMap(part => budoux.parse(part))
        .flatMap(c => c.split(/(?<=[0-9日節戦）)] )|(?<= )(?=[0-9第（(])/))
        .filter(Boolean)
        .map(c => c.replace(/ /g, '\u00A0')),
    ); // 区切りの端の空白も消えないように
  return chunkCache.get(t);
};
// いちばん長い区切りが1行に収まるよう、文字の大きさを上限で抑える（区切りの途中で折り返さないように）
const fitChunks = (text, size, min, width = W - PAD * 2) =>
  Math.max(min, Math.min(size, Math.floor((width * 0.95) / Math.max(1, ...chunks(text).map(len)))));
const wrapEl = (text, size, color, weight = 700, center = false) =>
  h(
    'div',
    {
      display: 'flex',
      flexWrap: 'wrap',
      justifyContent: center ? 'center' : 'flex-start',
      fontSize: size,
      fontWeight: weight,
      color,
      lineHeight: 1.4,
    },
    ...chunks(text).map(p => h('div', { display: 'flex' }, p)),
  );

/* ---------- デザイン：背景はユニフォームの布の画像。数字は白ふちの黒で大きく ---------- */
const P = {
  base: '#EFA9CC',
  panel: '#F8D0E4',
  deep: '#E62E8B',
  dark: '#2E2629',
  patch: '#E62E8B',
  stitch: '#FFF4FA',
  yellow: '#F2C14E',
};
// 背景：もらった布の画像（1080×1440。襟・丸いワッペン・筆の帯・網点・当て布・縫い目が描いてある）
let bg;
const bgUri = () =>
  (bg ||=
    'data:image/jpeg;base64,' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/assets/share/bg.jpg')).toString('base64'));
// 背景の丸いワッペンの中心と大きさ（アイコンをここに置く）
const BADGE = { x: 915, y: 154, size: 96 };
// 白いふち（文字のまわりを白で縁取る）＋右下の影
const outline = (w, shadow = 'rgba(120,20,45,.35)') => {
  const s = [];
  for (let a = 0; a < 16; a++)
    s.push(
      `${(Math.cos((a / 8) * Math.PI) * w).toFixed(1)}px ${(Math.sin((a / 8) * Math.PI) * w).toFixed(1)}px 0 #FFFFFF`,
    );
  s.push(`${w + 4}px ${w + 6}px 0 ${shadow}`);
  return s.join(', ');
};
// 下に引く黄色の筆の線
const underline = (w, color = P.yellow) =>
  svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="26" viewBox="0 0 ${w} 26"><path d="M6 15 C ${w * 0.3} 6, ${w * 0.6} 20, ${w - 8} 10" stroke="${color}" stroke-width="11" fill="none" stroke-linecap="round"/></svg>`,
  );
// 応援のひとことの最後の文字の右上に付ける「ぱっ」（文字のほうから外へ広がる向き）
const burstOf = color =>
  svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90" viewBox="0 0 90 90"><g transform="translate(90 0) scale(-1 1)" stroke="${color}" stroke-width="9" stroke-linecap="round"><line x1="12" y1="52" x2="42" y2="44"/><line x1="18" y1="22" x2="44" y2="36"/><line x1="44" y1="6" x2="54" y2="30"/></g></svg>`,
  );
const burst = burstOf(P.yellow);

// 大きな数字（白ふちの黒い数字＋白ふちのピンクの単位）
// 数字は画像（src/assets/share/digits。本人が用意した字。白ふち・影つき、背景は透明）を並べる
//   画像はどれも高さ 330px で、下の 30px は「,」のはみ出しぶん（数字の下の線は上から 300px）。値は横÷縦
const DIGIT_FILE = { '.': 'dot', ',': 'comma', '%': 'percent', '+': 'plus', '＋': 'plus', '-': 'minus', '−': 'minus' };
const DIGIT_RATIO = {
  0: 0.6121,
  1: 0.4273,
  2: 0.6394,
  3: 0.6333,
  4: 0.6182,
  5: 0.6061,
  6: 0.597,
  7: 0.5818,
  8: 0.6152,
  9: 0.597,
  dot: 0.3182,
  comma: 0.3606,
  percent: 0.7606,
  plus: 0.5939,
  minus: 0.6455,
};
const DIGIT_DESC = 30 / 330;
const DIGIT_KERN = 0.07; // 斜体なので、となりの字と少し重ねて詰める（高さに対して）
const digitKey = c => DIGIT_FILE[c] ?? c;
const digits = {};
const digitUri = k =>
  (digits[k] ||=
    'data:image/png;base64,' +
    fs.readFileSync(path.resolve(process.cwd(), `src/assets/share/digits/${k}.png`)).toString('base64'));
const heroUnit = size => Math.round(size * UNIT * 0.82);
// 大きな数字の横幅（文字の大きさ 1 あたり）
const heroWidth = t => {
  const m = String(t).match(/^(.*あたり)(.+)$/);
  const parts = [...(m ? [{ t: m[1], num: false }] : []), ...numParts(m ? m[2] : t)];
  return parts.reduce(
    (a, p) =>
      a +
      (p.num
        ? [...p.t].reduce((b, c) => b + (DIGIT_RATIO[digitKey(c)] ?? 0.6) - DIGIT_KERN, DIGIT_KERN)
        : [...p.t].reduce((b, c) => b + (c.codePointAt(0) > 0xff ? 1 : 0.53) * UNIT * 0.82, 0) + 0.02),
    0,
  );
};
const heroSize = (s, width, max, min) =>
  Math.max(min, Math.min(max, Math.floor((width * 0.96) / Math.max(0.5, heroWidth(s)))));
const heroNum = (text, size) => {
  const m = String(text).match(/^(.*あたり)(.+)$/);
  const parts = [...(m ? [{ t: m[1], num: false }] : []), ...numParts(m ? m[2] : text)];
  const u = heroUnit(size);
  return h(
    'div',
    { display: 'flex', alignItems: 'flex-end', whiteSpace: 'nowrap', lineHeight: 1 },
    ...parts.map(p =>
      p.num
        ? h(
            'div',
            { display: 'flex', alignItems: 'flex-end' },
            ...[...p.t].map((c, i) => {
              const k = digitKey(c);
              const w = Math.round((DIGIT_RATIO[k] ?? 0.6) * size);
              return img(digitUri(k), w, size, { marginLeft: i ? -Math.round(size * DIGIT_KERN) : 0 });
            }),
          )
        : h(
            'div',
            {
              display: 'flex',
              fontFamily: 'Jp',
              fontWeight: 900,
              fontSize: u,
              color: P.deep,
              textShadow: outline(5),
              // 数字の下の線にそろえる（画像の下の「,」のはみ出しぶんを上げる）。斜体の右下のすき間ぶん左へ寄せる
              marginLeft: -Math.round(size * 0.03),
              marginBottom: Math.round(size * DIGIT_DESC),
            },
            p.t,
          ),
    ),
  );
};

function topicBody(item) {
  const big = String(item.big || '');
  return [
    h(
      'div',
      { display: 'flex', marginTop: 22, paddingRight: 190 },
      wrapEl(
        item.headline,
        fitChunks(item.headline, fit(item.headline, 1500, 72, 48), 38, W - PAD * 2 - 190),
        P.dark,
        900,
      ),
    ),
    h(
      'div',
      { display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
      heroNum(big, heroSize(big, W - PAD * 2 - 40, 440, 120)),
    ),
    item.sub &&
      h(
        'div',
        { display: 'flex', flexDirection: 'column', alignItems: 'center', alignSelf: 'center', marginTop: 4 },
        // 背景の筆の線にかかっても読めるよう、白いふちを付ける
        h(
          'div',
          { display: 'flex', justifyContent: 'center', textAlign: 'center', textShadow: outline(4, 'rgba(0,0,0,0)') },
          wrapEl(item.sub, fitChunks(item.sub, fit(item.sub, 2600, 46, 32), 28), P.dark, 900),
        ),
        img(
          underline(Math.min(W - PAD * 2, Math.round(len(item.sub) * 30))),
          Math.min(W - PAD * 2, Math.round(len(item.sub) * 30)),
          26,
          { marginTop: -4 },
        ),
      ),
  ];
}

// ランキング：1位はいつも主役。人数や数字のあり・なしに関係なく、帯の上に白ふちの大きな名前と数字で出す。
// 2位から下は、縫い目つきの白い当て布に並べる
function rankBody(item) {
  const rows = (item.top5 || item.top || []).slice(0, 5);
  const firsts = rows.filter(r => r.rank === 1);
  const rest = rows.filter(r => r.rank !== 1);
  const n = firsts.length;
  // 1位の数字：全員同じなら1つだけ大きく
  const shared = firsts.every(r => r.display === firsts[0].display) ? firsts[0].display : '';
  // 下に2位以下が多いときは、1位を少しだけ小さくして、ぜんぶ収める
  const tight = rest.length >= 3 ? 0.86 : 1;
  const nameMax = Math.round((n === 1 ? (shared ? 104 : 124) : n === 2 ? 84 : n === 3 ? 68 : 58) * tight);
  const nameW = W - PAD * 2 - 40;
  const badge = size =>
    h(
      'div',
      {
        display: 'flex',
        width: size,
        height: size,
        borderRadius: size,
        flex: 'none',
        backgroundColor: C.gold,
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'Num',
        fontSize: Math.round(size * 0.66),
        fontWeight: 900,
        color: P.dark,
        paddingTop: 2,
        boxShadow: '0 0 0 6px #FFFFFF, 6px 8px 0 6px rgba(120,20,45,.3)',
      },
      '1',
    );
  const out = [
    h(
      'div',
      { display: 'flex', marginTop: 22, paddingRight: 190 },
      wrapEl(`${item.label} 1位は…`, fitChunks(`${item.label} 1位は…`, 68, 40, W - PAD * 2 - 190), P.dark, 900),
    ),
    h(
      'div',
      {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        flex: rest.length ? 'none' : 1,
        marginTop: 12,
        gap: n >= 4 ? 2 : 8,
      },
      // 「1」の丸（1人のときは名前の上に大きく、何人かのときは「1位タイ」の札）
      n === 1
        ? badge(Math.round(96 * tight))
        : h(
            'div',
            { display: 'flex', alignItems: 'center', gap: 14 },
            badge(72),
            h(
              'div',
              {
                display: 'flex',
                fontFamily: 'Jp',
                fontWeight: 900,
                fontSize: 44,
                color: '#FFFFFF',
                backgroundColor: P.dark,
                padding: '4px 20px',
              },
              `${n}${item.big?.includes('＆') || firsts[0]?.name.includes('＆') ? '組' : '人'}が1位タイ！`,
            ),
          ),
      ...firsts.map(r =>
        h(
          'div',
          { display: 'flex', alignItems: 'baseline', gap: 18 },
          h(
            'div',
            { display: 'flex', textShadow: outline(n === 1 ? 7 : 5) },
            nameEl(r.name, fit(r.name, shared ? nameW : nameW - 220, nameMax, 40), P.dark),
          ),
          !shared && r.display && numEl(r.display, Math.round(nameMax * 0.9), P.deep, P.deep),
        ),
      ),
      shared &&
        h(
          'div',
          { display: 'flex', marginTop: n === 1 ? 4 : 10 },
          heroNum(shared, heroSize(shared, W - PAD * 2 - 60, Math.round((n === 1 ? 250 : 180) * tight), 90)),
        ),
    ),
  ];
  if (rest.length) {
    const rowH = rest.length >= 4 ? 56 : 66;
    out.push(
      h(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          marginTop: 'auto',
          padding: '10px 26px',
          backgroundColor: 'rgba(255,248,250,.93)',
          border: `3px dashed ${P.deep}`,
          borderRadius: 18,
        },
        ...rest.map((r, i) => {
          const vSize = 46;
          const vW = r.display ? Math.ceil(numWidth(r.display) * vSize) + 10 : 0;
          return h(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              gap: 18,
              height: rowH,
              borderTop: i ? '2px dotted #E7A9C8' : 'none',
            },
            h(
              'div',
              {
                display: 'flex',
                width: 46,
                height: 46,
                borderRadius: 46,
                flex: 'none',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#FBE0EE',
                fontFamily: 'Num',
                fontSize: 34,
                fontWeight: 900,
                color: P.dark,
                paddingTop: 2,
              },
              String(r.rank),
            ),
            h(
              'div',
              { display: 'flex', flex: 1, minWidth: 0 },
              nameEl(r.name, fit(r.name, W - PAD * 2 - 130 - vW, 40, 26), P.dark),
            ),
            r.display && h('div', { display: 'flex', flex: 'none' }, numEl(r.display, vSize, P.dark, '#8A6B74')),
          );
        }),
      ),
    );
  }
  return out;
}

export function shareTree(item, asOf = SITE.roundLabel) {
  const isRank = item.kind === 'r';
  const tag = item.tag || (isRank ? 'RANKING' : 'TOPIC');
  const body = h(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      flex: 1,
      overflow: 'hidden',
      padding: `${PAD}px ${PAD}px 0`,
      position: 'relative',
    },
    h(
      'div',
      { display: 'flex', alignItems: 'center', gap: 16, paddingRight: 220, marginTop: 20 },
      h(
        'div',
        {
          display: 'flex',
          fontFamily: 'SairaLabel',
          fontWeight: 900,
          fontSize: 40,
          letterSpacing: 3,
          color: '#FFFFFF',
          backgroundColor: P.deep,
          padding: '2px 18px 0',
          lineHeight: 1.2,
        },
        tag,
      ),
      img(iconUri(item.icon, P.deep), 44, 44),
      h('div', { display: 'flex', fontSize: 38, color: P.deep, fontWeight: 900 }, item.label),
    ),
    ...(isRank ? rankBody(item) : topicBody(item)),
    item.cheer &&
      h(
        'div',
        {
          display: 'flex',
          flex: 'none',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: isRank ? 22 : 'auto',
          paddingTop: 16,
          marginBottom: 46,
        },
        h(
          'div',
          { display: 'flex', textShadow: outline(4, 'rgba(0,0,0,0)') },
          wrapEl(
            item.cheer,
            Math.min(
              isRank
                ? fit(item.cheer, W - PAD * 2 - 90, 56, 34)
                : fitChunks(item.cheer, fit(item.cheer, 1500, 66, 40), 34),
              Math.floor(((W - PAD * 2 - 100) * 0.95) / Math.max(1, ...chunks(item.cheer).map(len))),
            ),
            P.deep,
            900,
          ),
        ),
        img(burst, 60, 60, { alignSelf: 'flex-start', marginLeft: -22, marginTop: -22 }),
      ),
  );
  const foot = h(
    'div',
    {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      height: 150,
      padding: `0 ${PAD}px`,
      backgroundColor: '#FFFFFF',
      position: 'relative',
    },
    h(
      'div',
      { display: 'flex', alignItems: 'center', gap: 22 },
      img(logoUri(), 286, 64),
      h(
        'div',
        { display: 'flex', flexDirection: 'column', lineHeight: 1.35 },
        h('div', { display: 'flex', fontSize: 27, fontWeight: 900, color: '#6B6066' }, SITE.tagline),
        h('div', { display: 'flex', fontSize: 20, fontWeight: 700, color: C.muted }, '非公式サポーターサイト'),
      ),
    ),
    h(
      'div',
      {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        fontSize: 22,
        fontWeight: 700,
        color: C.muted,
        lineHeight: 1.4,
      },
      ...(item.timeless
        ? []
        : [
            h(
              'div',
              { display: 'flex', fontWeight: 900, color: C.fg, fontSize: 28 },
              `${item.upto ? `第${item.upto}節まで` : `${asOf}時点`}`,
            ),
          ]),
      ...creditOf(item).map(t => h('div', { display: 'flex' }, t)),
    ),
  );
  return h(
    'div',
    {
      width: W,
      height: H,
      display: 'flex',
      flexDirection: 'column',
      fontFamily: 'Jp',
      fontWeight: 700,
      position: 'relative',
      backgroundColor: P.base,
    },
    img(bgUri(), W, H, { position: 'absolute', left: 0, top: 0 }),
    // 背景の右上の丸いワッペンの中にアイコン
    img(iconUri(item.icon, P.deep), BADGE.size, BADGE.size, {
      position: 'absolute',
      left: BADGE.x - BADGE.size / 2,
      top: BADGE.y - BADGE.size / 2,
    }),
    body,
    foot,
  );
}

/* ---------- リンクカード（1200×630・横長）：X などで URL を貼ると出るサムネイル。中身は縦長の画像と同じ ---------- */
// ポストの文は短くし、内容はこの画像で伝える。白地にロゴ（ページごとのサムネイル og/p-〇〇.png と同じ雰囲気）。
// 布の背景は使わない（ファイルが軽くなり、X がカードを早く出せる）
const CW = 1200,
  CH = 630,
  CP = 54;
const K = { line: '#F9C3DE', soft: '#FFF1F8', deep: '#E62E8B' }; // 下線・ぱっ／2位からの欄の地／ラベルの色
// 区切り（chunks）ごとに詰めて並べたときの行数と、maxLines 行に収まるいちばん大きい字
const lines = (text, size, width) => {
  let n = text ? 1 : 0,
    x = 0;
  for (const c of chunks(text)) {
    const w = len(c) * size;
    if (x && x + w > width * 0.96) {
      n++;
      x = 0;
    }
    x += w;
  }
  return n;
};
const packSize = (text, width, maxLines, max, min) => {
  for (let z = max; z > min; z--) if (lines(text, z, width) <= maxLines) return z;
  return min;
};
function cardTopicBody(item) {
  const big = String(item.big || '');
  const hw = CW - CP * 2;
  // 補足は2行まで（長いときは字を小さく）
  const subSize = packSize(item.sub || '', hw, 2, 38, 22);
  const heroMax = lines(item.sub || '', subSize, hw) > 1 ? 170 : 200;
  return [
    h(
      'div',
      { display: 'flex', marginTop: 8, justifyContent: 'center' },
      wrapEl(item.headline, packSize(item.headline, hw, 1, 50, 30), P.dark, 900, true),
    ),
    h(
      'div',
      {
        display: 'flex',
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 0,
        minHeight: 0,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      },
      heroNum(big, heroSize(big, hw - 120, heroMax, 90)),
    ),
    item.sub &&
      h(
        'div',
        { display: 'flex', flexDirection: 'column', alignItems: 'center', alignSelf: 'center' },
        h(
          'div',
          { display: 'flex', justifyContent: 'center', textAlign: 'center', textShadow: outline(4, 'rgba(0,0,0,0)') },
          wrapEl(item.sub, subSize, P.dark, 900, true),
        ),
        lines(item.sub, subSize, hw) === 1 &&
          img(
            underline(Math.round(len(item.sub) * subSize * 0.8), K.line),
            Math.round(len(item.sub) * subSize * 0.8),
            22,
            { marginTop: -4 },
          ),
      ),
  ];
}
function cardRankBody(item) {
  const rows = (item.top5 || item.top || []).slice(0, 5);
  const all1 = rows.filter(r => r.rank === 1);
  const n = all1.length;
  const firsts = all1.slice(0, 3); // 横長は高さが足りないので、1位は3人（組）まで。それより多いときは「ほか〇人」
  const rest = rows.filter(r => r.rank !== 1).slice(0, 4);
  const unit = all1[0]?.name.includes('＆') ? '組' : '人';
  const shared = firsts.every(r => r.display === firsts[0].display) ? firsts[0].display : '';
  const leftW = rest.length ? 640 : CW - CP * 2;
  const nameMax = n === 1 ? (shared ? 80 : 88) : n === 2 ? 52 : 38;
  const badge = size =>
    h(
      'div',
      {
        display: 'flex',
        width: size,
        height: size,
        borderRadius: size,
        flex: 'none',
        backgroundColor: C.gold,
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'Num',
        fontSize: Math.round(size * 0.66),
        fontWeight: 900,
        color: P.dark,
        paddingTop: 2,
        boxShadow: '0 0 0 5px #FFFFFF, 5px 6px 0 5px rgba(120,20,45,.3)',
      },
      '1',
    );
  const left = h(
    'div',
    {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      width: leftW,
      gap: n >= 3 ? 0 : 4,
    },
    n === 1
      ? badge(56)
      : h(
          'div',
          { display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 },
          badge(44),
          h(
            'div',
            {
              display: 'flex',
              fontWeight: 900,
              fontSize: 26,
              color: '#FFFFFF',
              backgroundColor: P.dark,
              padding: '2px 14px',
            },
            `${n}${unit}が1位タイ！`,
          ),
        ),
    ...firsts.map(r =>
      h(
        'div',
        { display: 'flex', alignItems: 'baseline', gap: 14 },
        h(
          'div',
          { display: 'flex', textShadow: outline(n === 1 ? 6 : 4) },
          nameEl(r.name, fit(r.name, shared ? leftW - 20 : leftW - 180, nameMax, 30), P.dark),
        ),
        !shared && r.display && numEl(r.display, Math.round(nameMax * 0.85), P.deep, P.deep),
      ),
    ),
    n > firsts.length &&
      h('div', { display: 'flex', fontSize: 22, fontWeight: 900, color: P.dark }, `ほか${n - firsts.length}${unit}`),
    shared &&
      h(
        'div',
        { display: 'flex', marginTop: 2 },
        heroNum(shared, heroSize(shared, leftW - 40, n === 1 ? 150 : n === 2 ? 104 : 84, 60)),
      ),
  );
  const right =
    rest.length > 0 &&
    h(
      'div',
      {
        display: 'flex',
        flexDirection: 'column',
        width: CW - CP * 2 - leftW - 24,
        padding: '6px 20px',
        backgroundColor: K.soft,
        borderRadius: 16,
      },
      ...rest.map((r, i) => {
        const vSize = 36,
          vW = r.display ? Math.ceil(numWidth(r.display) * vSize) + 8 : 0;
        return h(
          'div',
          {
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            height: 52,
            borderTop: i ? `2px dotted ${K.line}` : 'none',
          },
          h(
            'div',
            {
              display: 'flex',
              width: 38,
              height: 38,
              borderRadius: 38,
              flex: 'none',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#FBE0EE',
              fontFamily: 'Num',
              fontSize: 28,
              fontWeight: 900,
              color: P.dark,
              paddingTop: 2,
            },
            String(r.rank),
          ),
          h(
            'div',
            { display: 'flex', flex: 1, minWidth: 0 },
            nameEl(r.name, fit(r.name, CW - CP * 2 - leftW - 24 - 100 - vW, 32, 20), P.dark),
          ),
          r.display && h('div', { display: 'flex', flex: 'none' }, numEl(r.display, vSize, P.dark, '#8A6B74')),
        );
      }),
    );
  return [
    h(
      'div',
      { display: 'flex', marginTop: 8, justifyContent: 'center' },
      wrapEl(`${item.label} 1位は…`, packSize(`${item.label} 1位は…`, CW - CP * 2, 1, 48, 30), P.dark, 900, true),
    ),
    h(
      'div',
      {
        display: 'flex',
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 0,
        minHeight: 0,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 24,
        marginTop: 4,
      },
      left,
      right,
    ),
  ];
}
export function cardTree(item, asOf = SITE.roundLabel) {
  const isRank = item.kind === 'r';
  const tag = item.tag || (isRank ? 'RANKING' : 'TOPIC');
  const credit = [
    ...(item.timeless ? [] : [item.upto ? `第${item.upto}節まで` : `${asOf}時点`]),
    ...creditOf(item),
  ].join('・');
  const cheerSize = Math.min(32, Math.floor(1000 / Math.max(1, len(item.cheer || '')))); // 1行に収める
  return h(
    'div',
    {
      width: CW,
      height: CH,
      display: 'flex',
      fontFamily: 'Jp',
      fontWeight: 700,
      position: 'relative',
      backgroundColor: '#FFFFFF',
    },
    h(
      'div',
      {
        display: 'flex',
        flexDirection: 'column',
        flexGrow: 1,
        position: 'relative',
        padding: `${CP - 18}px ${CP}px 0`,
      },
      // 上の段：左にロゴ、右に種類とラベル
      h(
        'div',
        { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
        img(logoUri(), 232, 52),
        h(
          'div',
          { display: 'flex', alignItems: 'center', gap: 12 },
          h(
            'div',
            {
              display: 'flex',
              fontFamily: 'SairaLabel',
              fontWeight: 900,
              fontSize: 28,
              letterSpacing: 2,
              color: '#FFFFFF',
              backgroundColor: K.deep,
              padding: '1px 14px 0',
              lineHeight: 1.2,
              borderRadius: 6,
            },
            tag,
          ),
          img(iconUri(item.icon, K.deep), 32, 32),
          h('div', { display: 'flex', fontSize: 28, color: K.deep, fontWeight: 900 }, item.label),
        ),
      ),
      ...(isRank ? cardRankBody(item) : cardTopicBody(item)),
      // 応援のひとこと（まんなか）
      item.cheer &&
        h(
          'div',
          { display: 'flex', flex: 'none', alignItems: 'center', justifyContent: 'center', marginTop: 6 },
          h(
            'div',
            { display: 'flex', textShadow: outline(4, 'rgba(0,0,0,0)') },
            wrapEl(item.cheer, cheerSize, K.deep, 900),
          ),
          img(burstOf(K.line), 44, 44, { alignSelf: 'flex-start', marginLeft: -16, marginTop: -18 }),
        ),
      // いちばん下のまんなか：サイトの説明・時点・データ元
      h('div', { display: 'flex', flex: 'none', height: 46 }),
      h(
        'div',
        { display: 'flex', position: 'absolute', left: 0, right: 0, bottom: 12, justifyContent: 'center' },
        h(
          'div',
          { display: 'flex', fontSize: 17, color: C.muted, lineHeight: 1.35 },
          [`${SITE.tagline}・非公式サポーターサイト`, credit].filter(Boolean).join('　｜　'),
        ),
      ),
    ),
  );
}

/* ---------- ほかのポストのリンクカード（試合・シーズン・対戦成績・選手・てげ好きなど。tools/postcards.mjs が使う） ----------
 * item = { tag, label, headline, rows（本文の行。「／」で分けたもの）, credit（時点・データ元） }
 * ポストの文の1行目を見出し、残りの行を本文として、白地にそのまま見せる（何をポストしたかがカードでわかる） */
export function postCardTree(item) {
  const hw = CW - CP * 2;
  const rows = (item.rows || []).slice(0, 12);
  const two = rows.length > 5; // 6行以上は2列
  const perCol = two ? Math.ceil(rows.length / 2) : rows.length;
  const colW = two ? (hw - 40) / 2 : hw;
  const headSize = packSize(item.headline, hw, rows.length ? 2 : 3, rows.length ? 50 : 64, 28);
  const headLines = lines(item.headline, headSize, hw);
  const avail = CH - 36 - 60 - 16 - headLines * headSize * 1.4 - 70; // 本文に使える高さ
  const longest = Math.max(1, ...rows.map(len));
  // 長い行は折り返す（字は小さくしすぎない）
  const rowSize = rows.length
    ? Math.min(40, Math.floor(avail / (perCol * 1.5)), Math.max(26, Math.floor((colW * 0.96) / longest)))
    : 0;
  const rowEl = r => h('div', { display: 'flex', justifyContent: 'center' }, wrapEl(r, rowSize, P.dark, 700, true));
  const cols = two ? [rows.slice(0, perCol), rows.slice(perCol)] : [rows];
  return h(
    'div',
    {
      width: CW,
      height: CH,
      display: 'flex',
      fontFamily: 'Jp',
      fontWeight: 700,
      position: 'relative',
      backgroundColor: '#FFFFFF',
    },
    h(
      'div',
      {
        display: 'flex',
        flexDirection: 'column',
        flexGrow: 1,
        position: 'relative',
        padding: `${CP - 18}px ${CP}px 0`,
      },
      h(
        'div',
        { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
        img(logoUri(), 232, 52),
        h(
          'div',
          { display: 'flex', alignItems: 'center', gap: 12 },
          h(
            'div',
            {
              display: 'flex',
              fontFamily: 'SairaLabel',
              fontWeight: 900,
              fontSize: 28,
              letterSpacing: 2,
              color: '#FFFFFF',
              backgroundColor: K.deep,
              padding: '1px 14px 0',
              lineHeight: 1.2,
              borderRadius: 6,
            },
            item.tag,
          ),
          h('div', { display: 'flex', fontSize: 28, color: K.deep, fontWeight: 900 }, item.label),
        ),
      ),
      h(
        'div',
        { display: 'flex', flexDirection: 'column', flexGrow: 1, justifyContent: 'center', gap: 14 },
        h('div', { display: 'flex', justifyContent: 'center' }, wrapEl(item.headline, headSize, P.dark, 900, true)),
        rows.length > 0 &&
          h(
            'div',
            {
              display: 'flex',
              gap: 40,
              justifyContent: 'center',
              padding: '14px 24px',
              backgroundColor: K.soft,
              borderRadius: 16,
            },
            ...cols.map(c =>
              h(
                'div',
                { display: 'flex', flexDirection: 'column', alignItems: 'center', width: two ? colW - 24 : hw - 48 },
                ...c.map(rowEl),
              ),
            ),
          ),
      ),
      h('div', { display: 'flex', flex: 'none', height: 46 }),
      h(
        'div',
        { display: 'flex', position: 'absolute', left: 0, right: 0, bottom: 12, justifyContent: 'center' },
        h(
          'div',
          { display: 'flex', fontSize: 17, color: C.muted, lineHeight: 1.35 },
          [`${SITE.tagline}・非公式サポーターサイト`, item.credit].filter(Boolean).join('　｜　'),
        ),
      ),
    ),
  );
}
export const renderPostCardJpg = item => renderJpg(postCardTree(item), CW, CH);

// ---- 作った画像を手元にとっておく（ビルドを速くする） ----
// 画像1枚を作るのに約1秒かかり、ビルドの時間の大半を占める。中身（画像の組み立て）・このファイル・字体が前回と同じなら、
// 前に作った JPEG をそのまま使う。置き場所は node_modules/.cache/tegesta-share（git には入らない。消しても作り直すだけ）
const CACHE_DIR = path.resolve(process.cwd(), 'node_modules/.cache/tegesta-share');
const CACHE_DAYS = 7; // これより長く使われなかった画像は消す（GitHub の保管場所がふくらまないように）
let codeKey,
  pruned = false;
const sha = (...xs) => {
  const h = crypto.createHash('sha256');
  for (const x of xs) h.update(x);
  return h.digest('hex');
};
function cacheKey(tree) {
  codeKey ||= sha(
    fs.readFileSync(fileURLToPath(import.meta.url)),
    ...fs
      .readdirSync(FONT_DIR)
      .sort()
      .map(n => `${n}:${fs.statSync(path.join(FONT_DIR, n)).size}`),
  );
  return sha(codeKey, JSON.stringify(tree));
}
function prune() {
  if (pruned) return;
  pruned = true;
  const old = Date.now() - CACHE_DAYS * 86400e3;
  try {
    for (const n of fs.readdirSync(CACHE_DIR)) {
      const f = path.join(CACHE_DIR, n);
      if (fs.statSync(f).mtimeMs < old) fs.rmSync(f, { force: true });
    }
  } catch {
    /* まだない */
  }
}

export const renderShareJpg = item => renderJpg(shareTree(item), W, H);
/** リンクカードの画像（1200×630） */
export const renderCardJpg = item => renderJpg(cardTree(item), CW, CH);
async function renderJpg(tree, width, height) {
  let file;
  try {
    // import.meta.url がビルドの中で読めないときは、とっておかずに毎回作る
    file = path.join(CACHE_DIR, `${cacheKey(tree)}.jpg`);
    prune();
    const hit = fs.readFileSync(file);
    const now = new Date();
    fs.utimesSync(file, now, now); // 使った印（古いものを消すときの目安）
    return hit;
  } catch {
    /* なければ作る */
  }
  const svg = await satori(tree, { width, height, fonts: loadFonts() });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
  // 布の写真の質感を残したまま軽くするため JPEG にする（sharp は Astro が使っている部品）。
  // どのアプリでも受け取れるよう、いちばん一般的な形（ベースライン・4:2:0）にする。
  // 以前の「プログレッシブ・4:4:4」は、Android の X アプリで共有すると送信に失敗することがあったため
  const { default: sharp } = await import('sharp');
  const jpg = await sharp(png)
    .jpeg({ quality: 86, progressive: false, chromaSubsampling: '4:2:0', optimiseCoding: true })
    .toBuffer(); // mozjpeg を使うとプログレッシブになるので使わない
  if (file)
    try {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.writeFileSync(file, jpg);
    } catch {
      /* とっておけなくてもよい */
    }
  return jpg;
}

/** リンクカードでポストするときの短い文（見出し1行＋ハッシュタグ）。中身はカードの画像にあるので、自分のコメントを書く余白を残す */
export function shortPost(item) {
  if (item.kind !== 'r') return `${item.headline.split('\n')[0]}\n${SITE.hashtags}`;
  // ランキング：1位が3人（組）以上のときは「〇〇ほか〇人（組）」にまとめる
  const firsts = (item.top5 || item.top || []).filter(r => r.rank === 1);
  const all = String(item.big || '').split('・');
  const n = Math.max(firsts.length, all.length);
  const who = n > 2 ? `${all[0]}ほか${n - 1}${all[0].includes('＆') ? '組' : '人'}` : all.join('・');
  return `${item.label} 1位は${who}！\n${item.src === 'Football LAB' ? `${LAB_CREDIT}\n` : ''}${SITE.hashtags}`;
}
