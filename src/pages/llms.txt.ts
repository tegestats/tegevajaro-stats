// llms.txt：AI 向けのサイト紹介（https://llmstxt.org の形）。数字はビルドした日の時点で、サイトに載っているものだけ
import { SITE } from '../config/site.js';
import { CLUB_LIST } from '../config/clubs.js';
import { getData, readCsv } from '../lib/data.js';
import { facts, faqItems } from '../lib/seo.js';
import { readSuki, tagCounts } from '../lib/suki.js';

export const GET = () => {
  const d = getData();
  const FULL = Object.fromEntries(CLUB_LIST);
  const fixtures = readCsv('fixtures');
  const { sr } = facts(d, fixtures);
  const suki = readSuki(),
    sukiN = suki.length;
  const page = (p, name, what) => `- [${name}](${SITE.url}/${p}): ${what}`;
  const body = [
    `# ${SITE.name}（${SITE.tagline}）`,
    '',
    `> ${SITE.team}（J2）を応援する個人が運営する、非公式のサポーターサイト。Jリーグ公式サイトなどの公開データから、選手ランキング・注目トピック・試合ハイライト・日程・宮崎の観戦情報をまとめています。クラブ・Jリーグの公式サイトではありません。`,
    '',
    `- データの時点：${SITE.roundLabel}（${SITE.lastMatch}まで、${SITE.asOf}更新）。試合のあとに更新します`,
    `- 今季の成績：J2${SITE.rank ? ` ${SITE.rank}位${SITE.rankPending ? '（暫定）' : ''}` : ''}・${sr.w}勝${sr.d}分${sr.l}敗・勝ち点${sr.pts}・${sr.gf}得点${sr.ga}失点`,
    '- 出典：Jリーグ公式サイト（試合結果・出場記録・選手情報）、Football LAB（シュート・ゴール期待値などのプレーデータ）、クラブ公式サイト・各メディア',
    '- ランキングは公開データをもとに独自に集計したもので、公式記録ではありません',
    '- 運営の方針：広告・収益化はしていません。選手や試合の写真・試合の映像・クラブやJリーグのロゴ・エンブレム・チャントの歌詞は使わず、公開されている記録（事実）だけを各サイトの利用規約に沿って出典を明記して使っています。動画や記事はリンクで紹介するだけです。権利者の方からのご連絡には確認できしだい対応します（くわしくは /about/）',
    '',
    '## ページ',
    page('', '注目トピック', '今季の記録から作った話題・直近5試合の成績・よくある質問'),
    page('ranking/', '選手ランキング', '得点・アシスト・出場時間・決勝ゴールなど、選手ごとのランキング'),
    page('players/', '選手名鑑・チームデータ', '背番号・年齢・出身地・出身校、平均年齢などのチームデータ'),
    page('goals/', '試合ハイライト・スタメン', '各試合のハイライト動画・ゴール・スタメン'),
    page('schedule/', '試合日程', 'これからの試合（節・日時・ホーム／アウェイ・会場・前回の対戦）'),
    page(
      'history/',
      '歴史',
      '2021年からの全試合の結果・得点者、シーズンごとの順位、相手ごとの対戦成績、通算得点ランキング',
    ),
    page(
      'chants/',
      'チャント',
      '選手チャント・チームチャントのコール・原曲・音源（チャントは宮崎ブーゲンビリーバー作）',
    ),
    page(
      'stagru/',
      'スタグル',
      'ホームゲームに出店したスタジアムグルメのお店と、おすすめメニューの記録（クラブ公式サイトのお知らせから）',
    ),
    ...(SITE.quiz
      ? [
          page(
            'quiz/',
            'クイズ',
            '1日3問（土日は超難問も）のテゲバのクイズ。答えると豆知識が図鑑にたまる。記録は見た人の端末の中だけ',
          ),
        ]
      : []),
    page('links/', 'リンク', 'テゲバを応援・発信している団体やYouTubeチャンネル'),
    page('spots/', 'みやざき情報', 'スタジアムへのアクセスと、テゲサポおすすめの宮崎のスポット'),
    page(
      'oshiete/',
      '教えて！',
      'みんなでつくるページ（みやざき・リンク・てげ好き）への案内。投稿は各ページの下で受け付ける',
    ),
    page('contact/', 'テゲスタ！への連絡', 'テゲスタ！にほしい機能・掲載をやめる依頼・お問い合わせの受付'),
    page(
      'tegesuki/',
      'てげ好き',
      `テゲサポが語る「テゲバの好きなところ」の声${sukiN ? `（${sukiN}件）` : ''}。選手・応援・スタジアム・宮崎などのタグつき`,
    ),
    page(
      'yosou/',
      'みんなの予想',
      '次の試合のスタメン予想（フォーメーションに選手を並べて画像でポスト）と、スコア予想（テゲサポのみんなで予想し、試合のあとは答え合わせ）',
    ),
    page('updates/', '更新履歴', 'いつ何を更新したか'),
    page(
      'about/',
      'このサイトについて',
      '運営（個人・非公式・広告や収益化なし）、データの出典と使い方、使っていないもの（写真・映像・エンブレム・歌詞）、確かめた利用規約、投稿と個人情報の扱い',
    ),
    '',
    // テゲサポの声：どんな声が多いか（タグ別の数）と、新しい声をいくつか（全文は /tegesuki/）
    ...(sukiN
      ? [
          '## テゲサポの声（てげ好き）',
          `- ${sukiN}件の声。多い話題：${
            tagCounts(suki)
              .map(t => `${t.tag} ${t.n}件`)
              .join('・') || 'なし'
          }`,
          ...suki.slice(0, 5).map(r => {
            const b = [...r.body.replace(/\s+/g, ' ')];
            return `- 「${b.slice(0, 80).join('')}${b.length > 80 ? '…' : ''}」（${r.date}）`;
          }),
          '',
        ]
      : []),
    // 直近の試合・これからの試合・選手（AI が「いつ時点の何か」を取り違えないよう、日付と節を入れる）
    '## 直近5試合',
    ...d.matches
      .slice(-5)
      .reverse()
      .map(
        m =>
          `- 第${m.round}節 ${m.date} ${m.ha === 'H' ? 'ホーム' : 'アウェイ'} ${FULL[m.opponent] || m.opponent}戦 ${m.gf}-${m.ga}（${m.result === '勝' ? '勝ち' : m.result === '分' ? '分け' : '負け'}）`,
      ),
    '',
    '## これからの試合',
    ...fixtures
      .filter(f => Number(f.round) > Math.max(0, ...d.matches.map(m => Number(m.round))))
      .slice(0, 5)
      .map(
        f =>
          `- 第${f.round}節 ${f.date}${f.kickoff ? ` ${f.kickoff}` : ''} ${f.ha === 'H' ? 'ホーム' : 'アウェイ'} ${f.opponent_full || f.opponent}戦（${f.venue}）`,
      ),
    '',
    `## 選手（背番号・ポジション・今季のJ2リーグ戦の出場と得点、${SITE.roundLabel}時点）`,
    ...d.players
      .filter(p => !SITE.notInSquad.includes(p.name))
      .sort((a, b) => Number(a.no) - Number(b.no))
      .map(
        p => `- ${p.no} ${p.name}（${p.pos}）${Number(p.apps) || 0}試合${Number(p.goals) ? `・${p.goals}得点` : ''}`,
      ),
    '',
    '## よくある質問',
    ...faqItems(d, fixtures).map(x => `- ${x.q} ${x.a}`),
    '',
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
