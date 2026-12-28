// クイズの問題（答えつき）と出題表の置き場所。GitHub は誰でも見られるので、暗号にした vault.enc だけを置く（ビルド・道具・テスト用。ブラウザには入らない）
//   読める形：private/quiz/（git に入らない。直すときだけ使う）。サイトを作るときは、いつも vault.enc を開いて使う
//   鍵：~/.tegesta/quiz.key か、環境変数 QUIZ_KEY（GitHub Actions 用）。くわしくは docs/quiz.md「問題の置き場所」
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

export const VAULT = 'src/quiz/vault.enc';
export const KEY_FILE = path.join(os.homedir(), '.tegesta', 'quiz.key');
const MAGIC = 'TGQ1';

export function seal(data, key) {
  const iv = crypto.randomBytes(12),
    c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(zlib.gzipSync(JSON.stringify(data), { level: 9 })), c.final()]);
  return Buffer.concat([Buffer.from(MAGIC), iv, c.getAuthTag(), body]);
}
export function unseal(buf, key) {
  if (buf.subarray(0, 4).toString() !== MAGIC) throw new Error('クイズの暗号ファイルの形がちがう');
  const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(4, 16));
  d.setAuthTag(buf.subarray(16, 32));
  return JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(buf.subarray(32)), d.final()])));
}

/** 鍵。なければ null */
export function quizKey() {
  const hex = process.env.QUIZ_KEY || (fs.existsSync(KEY_FILE) ? fs.readFileSync(KEY_FILE, 'utf8') : '');
  if (!hex.trim()) return null;
  if (!/^[0-9a-f]{64}$/.test(hex.trim())) throw new Error('クイズの鍵の形がちがう（16進数の64文字）');
  return Buffer.from(hex.trim(), 'hex');
}

/** 問題と出題表 { questions, schedule }。鍵のない環境（GitHub の自動テストなど）では null */
export function readVault() {
  const key = quizKey();
  return key && unseal(fs.readFileSync(VAULT), key);
}
/** クイズを出すサイトを作るとき用。鍵がなければ、理由を出して止まる */
export function needVault() {
  const v = readVault();
  if (!v) throw new Error(`クイズの鍵がない（${KEY_FILE} か QUIZ_KEY）。docs/quiz.md「問題の置き場所」を見る`);
  return v;
}
