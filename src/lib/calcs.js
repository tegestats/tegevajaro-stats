// ランキング・話題の計算の入口。計算の中身は calcs/ に、出すものごとに分けてある
//   calcs/profiles.js … 選手のプロフィールから（年齢・出身地・母校・チームデータ）
//   calcs/records.js  … 個人のランキング
//   calcs/topics.js   … チームの記録と「今季の話題」
//   calcs/season.js   … 手で書きかえる値（Football LAB のデータの範囲・祝日）
//
// 計算はどれも純粋関数（同じ入力なら同じ結果。ファイルの読み書きや画面の操作はしない）。
//   inputs … 使うデータの名前。src/data/ の CSV、またはほかの計算の id
//   fn     … inputs と同じ順でデータを受け取り、結果の行の配列を返す。CSV の値はすべて文字列なので、使う前に Number() にする
//   title・description … 読む人のための説明（画面には出ない）
import { defineProfiles } from './calcs/profiles.js';
import { defineRecords } from './calcs/records.js';
import { defineTopics } from './calcs/topics.js';

/**
 * すべての計算をして、元のデータと結果を1つにまとめて返す。
 * data：{ 名前: CSV の行の配列 }　asOf：年齢を数える基準日（YYYY-MM-DD）
 */
export function computeAll(data, asOf) {
  const defs = {};
  const define = (id, def) => {
    defs[id] = def;
  };
  defineProfiles(define, asOf);
  defineRecords(define);
  defineTopics(define);

  // 使うデータ（inputs）がそろったものから順に計算する。ほかの計算の結果を使うものは、あとに回る
  const out = { ...data };
  const pending = Object.keys(defs);
  let guard = 0; // inputs の名前をまちがえたとき、いつまでも終わらなくなるのを防ぐ上限
  while (pending.length && guard++ < 100) {
    const id = pending.shift();
    const def = defs[id];
    if (!def.inputs.every(k => k in out)) {
      pending.push(id);
      continue;
    }
    out[id] = def.fn(...def.inputs.map(k => out[k]));
  }
  if (pending.length) throw new Error('未解決の計算: ' + pending.join(', '));
  return out;
}
