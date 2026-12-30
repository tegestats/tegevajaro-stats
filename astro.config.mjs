// @ts-check
import { defineConfig } from 'astro/config';
import phraseBreak from './integrations/phrase-break.mjs';
import stableNames from './integrations/stable-names.mjs';
import { createHash } from 'node:crypto';
import { SITE } from './src/config/site.js';
import {
  YOSOU_EARLY,
  SPOTS_EARLY,
  LANG_EARLY,
  NAV_EARLY,
  NAV_END,
  PNO_EARLY,
  MATCHDAY_EARLY,
  SWEEP_EARLY,
  HEARTS_EARLY,
  VT_STYLE,
} from './src/config/inline.js';

// おすすめスポット：投稿の送り先（Cloudflare Workers）とボット対策（Turnstile）だけ外部を許可する
const spotsApiOrigin = SITE.spots.api ? new URL(SITE.spots.api).origin : '';
const TURNSTILE = 'https://challenges.cloudflare.com';
// アクセス解析（Cloudflare Web Analytics）：スクリプトの読み込み先と、数えた結果の送り先
const CF_BEACON = 'https://static.cloudflareinsights.com';
const CF_RUM = 'https://cloudflareinsights.com';

// テゲサポカード：テスト用サイトのときだけページを作る（本番のビルドには入らない）。公開するときは docs/card.md
export const cardPages = (on = SITE.test) => ({
  name: 'card-pages',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      if (!on) return;
      injectRoute({ pattern: '/card', entrypoint: './src/card/card.astro' });
      injectRoute({ pattern: '/card/safety', entrypoint: './src/card/safety.astro' });
      injectRoute({ pattern: '/card/sw.js', entrypoint: './src/card/sw.js.js' });
      injectRoute({ pattern: '/card/guide', entrypoint: './src/card/guide.astro' });
    },
  },
});

// クイズ：出すか出さないかは site.js の QUIZ_OPEN で決める（docs/quiz.md）
export const quizPages = (on = SITE.quiz) => ({
  name: 'quiz-pages',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      if (!on) return;
      injectRoute({ pattern: '/quiz', entrypoint: './src/quiz/quiz.astro' });
      injectRoute({ pattern: '/quiz/q/[n].json', entrypoint: './src/quiz/part.json.js' });
    },
  },
});

export default defineConfig({
  site: 'https://tegestats.com',
  base: '/',
  // テスト用サイトは dist-test に作る（本番の dist と混ざらないように）
  outDir: SITE.test ? './dist-test' : './dist',
  trailingSlash: 'always',
  build: { format: 'directory' },
  markdown: { syntaxHighlight: false },
  // ページの先読み：サイト内のリンクはマウスが乗ったら、メニューは画面に見えたら（データセーバー・遅い回線では自動で休む）
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  // 日本語を文節で改行する（BudouX で <wbr> を入れる）
  // CSS・JS のファイル名を公開のたびに変えない（integrations/stable-names.mjs）
  integrations: [cardPages(), quizPages(), phraseBreak(), stableNames()],
  // CSP：ページで使うスクリプト・スタイルだけを許可（GitHub Pages はヘッダーを設定できないので meta で出す）
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        `connect-src 'self'${spotsApiOrigin ? ' ' + spotsApiOrigin : ''}${SITE.cardApi ? ' ' + new URL(SITE.cardApi).origin : ''}${SITE.cfBeacon ? ' ' + CF_RUM : ''}`,
        `frame-src ${TURNSTILE}`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'none'",
        'upgrade-insecure-requests',
      ],
      styleDirective: {
        resources: ["'self'"],
        hashes: [`sha256-${createHash('sha256').update(VT_STYLE).digest('base64')}`],
      },
      scriptDirective: {
        resources: ["'self'", TURNSTILE, ...(SITE.cfBeacon ? [CF_BEACON] : [])],
        // ページに直接書く小さなスクリプト（src/config/inline.js）は、中身のハッシュで1つずつ許可する
        hashes: [
          YOSOU_EARLY,
          SPOTS_EARLY,
          LANG_EARLY,
          NAV_EARLY,
          NAV_END,
          PNO_EARLY,
          MATCHDAY_EARLY,
          SWEEP_EARLY,
          HEARTS_EARLY,
        ].map(s => `sha256-${createHash('sha256').update(s).digest('base64')}`),
      },
    },
  },
});
