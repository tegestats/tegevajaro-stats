// クイズの記録の読み書き（このスマホの中だけ）。保存できない環境では、開いているあいだだけ覚えて遊べるようにする
import { KEY, parse, jstDay, addDays } from './core.js';
let mem = '';
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
export function load() { return parse(get(KEY) ?? mem); }
export function save(rec) { mem = JSON.stringify(rec); try { localStorage.setItem(KEY, mem); } catch { /* 保存できなくても遊べる */ } }
// テスト用サイトだけ：日付をずらす（data-test のあるページでだけ使う）
const DAY = 'tg:quiz-test-day';
let shift = null;
export const testShift = () => shift ?? (Number(get(DAY)) || 0);
export function setTestShift(n) { shift = n; try { localStorage.setItem(DAY, String(n)); } catch { /* 開いているあいだだけ */ } }
export const today = test => addDays(jstDay(), test ? testShift() : 0);
