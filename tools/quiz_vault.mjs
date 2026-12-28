// クイズの問題（答えつき）を、読める形（private/quiz/）と暗号（src/quiz/vault.enc）のあいだで移す（docs/quiz.md「問題の置き場所」）
//   npm run quiz:open … 暗号を開いて private/quiz/ に出す（直す前に。手元に別の中身があれば、日時の付いた控えに残す）
//   npm run quiz:save … private/quiz/ を点検して、暗号にしまう（直したあとに）
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { readCsv } from '../src/lib/data.js';
import { quizFacts, checkQuestions } from '../src/quiz/plan.js';
import { VAULT, KEY_FILE, seal, quizKey, readVault, needVault } from '../src/quiz/vault.js';

const DIR = 'private/quiz',
  FILES = ['questions', 'schedule'],
  file = n => path.join(DIR, `${n}.json`);
const text = {
  questions: x => JSON.stringify(x, null, 1) + '\n',
  // 出題表は1日1行（変わった日が見やすいように）
  schedule: x =>
    `{\n"days": {\n${Object.entries(x.days)
      .map(([d, i]) => `"${d}": ${JSON.stringify(i)}`)
      .join(',\n')}\n},\n"super": ${JSON.stringify(x.super, null, 1)}\n}\n`,
};
const write = (n, s) => {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file(n), s, { mode: 0o600 });
};
/** 手元の読める形。なければ null */
export const readOpen = () =>
  FILES.every(n => fs.existsSync(file(n)))
    ? Object.fromEntries(FILES.map(n => [n, JSON.parse(fs.readFileSync(file(n), 'utf8'))]))
    : null;

export function open() {
  const v = needVault();
  const stamp = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 19).replace(/\D/g, '');
  for (const n of FILES) {
    const s = text[n](v[n]);
    if (fs.existsSync(file(n))) {
      if (isDeepStrictEqual(JSON.parse(fs.readFileSync(file(n), 'utf8')), v[n])) continue;
      fs.renameSync(file(n), path.join(DIR, `${n}-${stamp}.json`));
      console.log(`手元の ${n}.json は中身がちがったので、${n}-${stamp}.json に残しました`);
    }
    write(n, s);
  }
  console.log(`${DIR}/ に開きました（${v.questions.length}問）。直したら npm run quiz:save`);
}
export function save(data = readOpen()) {
  if (!data) throw new Error(`${DIR}/ に問題がない。先に npm run quiz:open`);
  const bad = checkQuestions(data.questions, quizFacts(readCsv));
  if (bad.length) throw new Error(bad.join('\n'));
  let key = quizKey();
  if (!key) {
    // 暗号がもうあるのに新しい鍵を作ると、ほかの PC で開けなくなる
    if (fs.existsSync(VAULT)) needVault();
    key = crypto.randomBytes(32);
    fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true, mode: 0o700 });
    fs.writeFileSync(KEY_FILE, key.toString('hex') + '\n', { mode: 0o600, flag: 'wx' });
    console.log(`クイズの鍵を作りました：${KEY_FILE}（パスワード管理アプリなどにも写しておく）`);
  }
  const pack = { questions: data.questions, schedule: data.schedule };
  for (const n of FILES) write(n, text[n](pack[n]));
  if (fs.existsSync(VAULT) && isDeepStrictEqual(readVault(), pack)) return console.log('変わったところはありません');
  fs.writeFileSync(VAULT, seal(pack, key));
  if (!isDeepStrictEqual(readVault(), pack)) throw new Error('しまった中身が元と合わない');
  console.log(`${VAULT} にしまいました（${data.questions.length}問）`);
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href)
  try {
    const run = { open, save }[process.argv[2]];
    if (!run) throw new Error('使い方：npm run quiz:open ／ npm run quiz:save');
    run();
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
