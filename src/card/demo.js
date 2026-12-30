// 見本のカード（テスト用サイトだけ）。カード帳の動きを、たくさん交換した状態で試すためのもの
// しるしが demo で始まるカードは、このスマホの中だけに置き、サーバーには送らない（store.js）
import { S, change, isDemo } from './store.js';
import { todayNo } from '../lib/cardcore.js';
import { OSHI_LINES } from '../lib/cardfind.js';

export const DEMO = 30;
const NAMES = ['ゆうた', 'さくら', 'まさ', 'てげうま', 'あおい', 'けんけん', 'ひなた', 'たろう', 'みなみ', 'そら', 'チキン南蛮', 'ひょっとこ', 'マンゴー', 'はにわ', 'Miya', 'こうちゃん', 'のんびり応援団', 'ゆずぽん', 'かんぱち', 'レタス巻き', 'てげてげ', 'しんちゃん', 'もも', 'りく', 'なっちゃん', 'おび天', 'かつお', 'くじら', 'うみがめ', 'つばき'];
const BIOS = ['', 'ホームは毎回いきます', '', '声をかけてください', '', '家族で応援しています'], MEMOS = ['', '', '', '', '駅で会った', '', '', 'となりの席だった'];
/** 推し・会った日・応援スタイル・再会・おそろい・メモを、まんべんなく混ぜる。steps：背番号の小さい10人に、色の10段階ちょうどの人数を付ける（全部で291枚） */
export function demoFriends(players, matches, styles, mine = null, steps = false) {
  const today = todayNo(), days = matches.filter(m => m.gf !== null && m.day < today).map(m => m.day).slice(-12).reverse(), first = days.at(-1) - 60, squad = players.filter(p => !p.off);
  const who = steps ? OSHI_LINES.flatMap((n, i) => Array(n).fill(squad[i % squad.length])) : null;
  return (who || NAMES).map((x, i) => {
    const name = who ? NAMES[i % NAMES.length] + (i + 1) : x;
    const p = squad[(i * 7) % squad.length], same = !!mine && i % 10 === 3, oshi = who ? { id: x.id, no: x.no } : same ? { id: mine.id, no: mine.no } : i % 11 === 5 ? { id: 0, no: 0 } : i % 13 === 6 ? null : { id: p.id, no: p.no };
    const f = { v: 1, name, day: i < 4 ? today : days[i % days.length], memo: MEMOS[i % MEMOS.length], style: i % 9 === 4 ? 'タオルを回す派' : styles[i % 8].id };
    if (oshi) f.oshi = oshi;
    if (BIOS[i % BIOS.length]) f.bio = BIOS[i % BIOS.length];
    if (oshi && mine && oshi.id === mine.id) f.sameOshi = true;
    if (i % 6 === 1) Object.assign(f, { met: 2 + (i % 4), first });
    return [`demo${String(i).padStart(3, '0')}`, f];
  });
}
export const hasDemo = () => S.order.some(isDemo);
export const dropDemo = () => change(s => { s.order = s.order.filter(k => !isDemo(k)); for (const k of Object.keys(s.friends)) if (isDemo(k)) delete s.friends[k]; });
export const putDemo = (...a) => { dropDemo(); const l = demoFriends(...a); return change(s => { Object.assign(s.friends, Object.fromEntries(l)); s.order.push(...l.map(x => x[0])); }); };
