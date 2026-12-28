// チームの成績（直近5試合・チームの記録）と、トップの「今季の話題」（見出し・大きな数字・補足・応援のひとこと）
import { cheerOf } from '../cheers.js';
import { HOLIDAYS } from './season.js';

export function defineTopics(define) {
  define('form', {
    inputs: ['matches'],
    title: '直近5試合の成績',
    description: '節の大きい順に5試合を取り、勝・分・敗を数える。',
    fn: matches => {
      const last = [...matches].sort((a, b) => Number(a.round) - Number(b.round)).slice(-5);
      const c = r => last.filter(x => x.result === r).length;
      return [{ w: c('勝'), d: c('分'), l: c('負') }];
    },
  });
  define('team_records', {
    inputs: ['matches', 'goals'],
    title: 'チームの記録',
    description:
      '最新の試合からさかのぼって負けなし・得点した試合・ホームで負けなしの数を数え、先制した試合の敗戦数とゴールを決めた選手の人数を出す。',
    fn: (matches, goals) => {
      const ms = [...matches].sort((a, b) => Number(a.round) - Number(b.round));
      const back = (list, ok) => {
        let c = 0;
        for (let i = list.length - 1; i >= 0 && ok(list[i]); i--) c++;
        return c;
      };
      const unbeaten = back(ms, m => m.result !== '負');
      const lead = ms.filter(m => m.first_goal === '宮崎');
      return [
        {
          unbeaten,
          unbeaten_from: unbeaten ? ms[ms.length - unbeaten].round : '',
          scoring: back(ms, m => Number(m.gf) > 0),
          home_unbeaten: back(
            ms.filter(m => m.ha === 'H'),
            m => m.result !== '負',
          ),
          lead_l: lead.filter(m => m.result === '負').length,
          scorers: new Set(goals.map(g => g.scorer)).size,
        },
      ];
    },
  });

  define('topics', {
    inputs: ['matches', 'goals_all', 'records', 'team_records', 'players', 'appearances'],
    title: 'SNS用トピック',
    description:
      '試合結果・全ゴール・個人記録から、拡散しやすい見出しと数字を作る。デーゲーム＝18時より前のキックオフ。遠征距離＝ホームスタジアムからアウェイ会場までの直線距離の往復。',
    fn: (matches, goals_all, records, team_records, players, appearances) => {
      const n = v => Number(v) || 0;
      const ms = [...matches].sort((a, b) => n(a.round) - n(b.round));
      const rec = list => {
        const w = list.filter(m => m.result === '勝').length,
          d = list.filter(m => m.result === '分').length;
        return {
          w,
          d,
          l: list.length - w - d,
          c: list.length,
          ppg: list.length ? (w * 3 + d) / list.length : 0,
          s: `${w}勝${d}分${list.length - w - d}敗`,
        };
      };
      const top = id => records.filter(r => r.record === id).sort((a, b) => b.value - a.value)[0];
      const T = [];
      const add = (id, emoji, label, headline, big, sub, cheer) =>
        T.push({ id, emoji, label, headline, big, sub, cheer: cheer || '' });
      const tr = team_records[0] || {};

      const pt = top('points');
      if (pt) {
        const pct = (pt.display.match(/チームの(\d+)%/) || [])[1];
        add(
          'points',
          '💰',
          '大黒柱',
          `${pt.name}、勝ち点の${pct}%を稼ぐ大黒柱！`,
          `${pct}%`,
          `この人のゴールで積み上げた勝ち点は${pt.value}`,
          '背中に声援をどっさり！',
        );
      }
      if (n(tr.unbeaten) >= 3)
        add(
          'unbeaten',
          '🛡️',
          '無敗街道',
          `リーグ戦${tr.unbeaten}試合、負け方を忘れ中！`,
          `${tr.unbeaten}試合`,
          `第${tr.unbeaten_from}節から一度も負けていない`,
          'このまま突き進もう！',
        );
      const lead = rec(ms.filter(m => m.first_goal === '宮崎'));
      if (lead.c)
        add(
          'lead',
          '🥇',
          '先制の法則',
          lead.l === 0 && lead.c >= 3 ? '先に決めたら、もう負けない！' : '先制した試合の成績',
          lead.s,
          `先に点を取った${lead.c}試合は${lead.s}`,
          'キックオフから声を出そう！',
        );
      // 前半を終えた時点のスコア（前半アディショナルタイムのゴールまで）
      const htLead = ms.filter(m => {
        const g = goals_all.filter(x => n(x.round) === n(m.round) && String(x.time).startsWith('前半'));
        return g.filter(x => x.team === '宮崎').length > g.filter(x => x.team !== '宮崎').length;
      });
      const ht = rec(htLead);
      if (ht.c >= 3 && ht.l === 0)
        add(
          'halftime',
          '🏁',
          '前半リードの法則',
          '前半リードで折り返せば、負けない！',
          ht.s,
          `前半をリードで終えた${ht.c}試合は${ht.s}`,
          '後半も声で押し切ろう！',
        );
      if (n(tr.scoring) >= 2)
        add(
          'scoring',
          '⚽',
          '連続得点',
          `${tr.scoring}試合連続ゴール中！`,
          `${tr.scoring}試合`,
          `第${ms[ms.length - n(tr.scoring)].round}節から、毎試合ゴールを奪い続けている`,
          'ノドの準備をしてスタジアムへ',
        );
      const homeRec = rec(ms.filter(m => m.ha === 'H'));
      if (n(tr.home_unbeaten) >= 3)
        add(
          'home',
          '🏟️',
          'ホーム無敗',
          `ホームで${tr.home_unbeaten}試合負けなし！`,
          `${tr.home_unbeaten}試合`,
          `ホームはテゲバの砦。今季のホームは${homeRec.s}`,
          '砦をスタンドの声で守ろう',
        );
      if (n(tr.scorers) > 0)
        add(
          'scorers',
          '🎉',
          'みんなで取る',
          `${tr.scorers}人がゴール！誰でも決められるチーム`,
          `${tr.scorers}人`,
          `今季の${ms.reduce((s, m) => s + n(m.gf), 0)}得点を${tr.scorers}人で分け合う`,
          '次は誰が決める？',
        );
      const sr = {};
      goals_all
        .filter(g => g.team === '宮崎')
        .forEach(g => {
          (sr[g.scorer] = sr[g.scorer] || new Set()).add(String(g.round));
        });
      const myth = Object.entries(sr)
        .map(([nm, set]) => ({ nm, r: rec(ms.filter(m => set.has(String(m.round)))) }))
        .filter(x => x.r.l === 0 && x.r.c >= 3)
        .sort((a, b) => b.r.c - a.r.c)[0];
      if (myth)
        add(
          'myth',
          '🙏',
          '不敗神話',
          `${myth.nm}が決めれば負けない！`,
          myth.r.s,
          `ゴールを決めた${myth.r.c}試合はすべて負けなし。不敗神話は続く`,
          '神話はまだまだ続く',
        );
      const st = top('streak');
      if (st)
        add(
          'streak',
          '🔥',
          '連続ゴール',
          /・継続中/.test(st.display)
            ? `${st.name}、${st.value}試合連続ゴール継続中！`
            : /再び/.test(st.display)
              ? `${st.name}、${st.value}試合連続ゴール！そして再び連続ゴール中`
              : `${st.name}、${st.value}試合連続ゴールを記録！`,
          `${st.value}試合`,
          st.display,
          'どこまで伸びるか楽しみ！',
        );
      const day = rec(ms.filter(m => n(String(m.kickoff).slice(0, 2)) < 18)),
        night = rec(ms.filter(m => n(String(m.kickoff).slice(0, 2)) >= 18));
      if (day.c)
        add(
          'daygame',
          '☀️',
          '昼の宮崎',
          day.l === 0 && day.c >= 3 ? 'デーゲーム負けなし！太陽は味方' : 'デーゲームの成績',
          day.s,
          `18時より前のキックオフは${day.s}`,
          '明るいうちからスタジアムへ',
        );
      // 平日＝月〜金で、祝日・休日でない日
      const wk = rec(ms.filter(m => ['月', '火', '水', '木', '金'].includes(m.weekday) && !HOLIDAYS.has(m.date)));
      if (wk.c)
        add(
          'weekday',
          '🏢',
          '平日の宮崎',
          wk.l === 0 && wk.d === 0 && wk.c >= 3 ? `平日開催は${wk.c}戦全勝！` : '平日開催の成績',
          wk.s,
          `平日（祝日をのぞく）の試合は${wk.s}`,
          '平日だって、声は届く',
        );
      const byMonth = {};
      ms.forEach(m => {
        const k = n(String(m.date).slice(5, 7));
        (byMonth[k] = byMonth[k] || []).push(m);
      });
      const mk = Object.keys(byMonth)
        .map(Number)
        .sort((a, b) => a - b);
      if (mk.length >= 2) {
        const f = rec(byMonth[mk[0]]),
          l = rec(byMonth[mk[mk.length - 1]]);
        if (l.c >= 2 && l.ppg > f.ppg)
          add(
            'monthly',
            '📈',
            '右肩上がり',
            `${mk[mk.length - 1]}月は${l.l === 0 ? '無敗' : l.s}！右肩上がり中`,
            `${l.s}`,
            mk.map(k => `${k}月 ${rec(byMonth[k]).s}`).join('／'),
            '乗るなら今です',
          );
      }
      const lo = rec(ms.filter(m => n(m.possession) < 50)),
        hi = rec(ms.filter(m => n(m.possession) >= 50));
      if (lo.c && hi.c)
        add(
          'possession',
          '🎯',
          '持たせて勝つ',
          lo.ppg > hi.ppg && lo.c >= 3 ? 'ボールは貸しても、勝ち点は貸さない！' : 'ボール保持と勝敗',
          lo.s,
          `保持率50%未満の試合は${lo.s}、50%以上は${hi.s}`,
          'したたかさも武器',
        );
      const out = rec(ms.filter(m => n(m.shots_for) < n(m.shots_against)));
      if (out.w >= 2)
        add(
          'outshot',
          '🥊',
          'シュート数じゃない',
          `少ないシュートで${out.w}勝！決めきる力`,
          `${out.w}勝`,
          `シュートが相手より少ない${out.c}試合で${out.s}。チャンスを決めきる勝負強さ`,
          '最後に笑うのはテゲバ',
        );
      const R = Math.PI / 180,
        km = (a, b) => {
          const x =
            Math.sin(((b[0] - a[0]) * R) / 2) ** 2 +
            Math.cos(a[0] * R) * Math.cos(b[0] * R) * Math.sin(((b[1] - a[1]) * R) / 2) ** 2;
          return 2 * 6371 * Math.asin(Math.sqrt(x));
        };
      const home = ms.find(m => m.ha === 'H');
      if (home) {
        // 会場の位置が入っていない試合は数えない（空の位置を 0,0 として計算しないように）
        const aw = ms.filter(m => m.ha === 'A' && n(m.venue_lat) && n(m.venue_lng));
        const total = Math.round(
          aw.reduce((s, m) => s + 2 * km([n(home.venue_lat), n(home.venue_lng)], [n(m.venue_lat), n(m.venue_lng)]), 0),
        );
        const far = aw
          .map(m => ({ m, d: km([n(home.venue_lat), n(home.venue_lng)], [n(m.venue_lat), n(m.venue_lng)]) }))
          .sort((a, b) => b.d - a.d)[0];
        add(
          'travel',
          '✈️',
          'アウェイ遠征',
          `今季のアウェイ遠征は往復約${total.toLocaleString()}km！`,
          `${total.toLocaleString()}km`,
          `地球${((total / 40075) * 100).toFixed(0)}%周分（直線距離）。最遠は${far.m.opponent}戦の約${Math.round(far.d).toLocaleString()}km`,
          '声はどこまでも届く',
        );
      }
      const avg = list => (list.length ? Math.round(list.reduce((s, m) => s + n(m.attendance), 0) / list.length) : 0);
      const ha = avg(ms.filter(m => m.ha === 'H')),
        aa = avg(ms.filter(m => m.ha === 'A'));
      const big = [...ms].sort((a, b) => n(b.attendance) - n(a.attendance))[0];
      if (big)
        add(
          'crowd',
          '🏟️',
          '大観衆',
          `最多観客は${big.opponent}戦の${n(big.attendance).toLocaleString()}人！`,
          `${n(big.attendance).toLocaleString()}人`,
          `ホームの平均観客は${ha.toLocaleString()}人、アウェイは${aa.toLocaleString()}人`,
          'この記録を塗り替えよう',
        );
      const hGames = ms.filter(m => m.ha === 'H' && n(m.attendance) > 0);
      const hTotal = hGames.reduce((s, m) => s + n(m.attendance), 0);
      const hBig = [...hGames].sort((a, b) => n(b.attendance) - n(a.attendance))[0];
      if (hGames.length >= 2)
        add(
          'homecrowd',
          '🎉',
          'ホームに集まった人',
          `今季のホームゲームに、のべ${hTotal.toLocaleString()}人！`,
          `${hTotal.toLocaleString()}人`,
          `ホーム${hGames.length}試合の入場者数の合計。いちばん多かったのは${hBig.opponent}戦の${n(hBig.attendance).toLocaleString()}人`,
          '次のホームゲームで会おう！',
        );
      // ラスト15分（後半30分以降）の宮崎のゴール
      const mine = goals_all.filter(g => g.team === '宮崎');
      const late = mine.filter(g => n(g.minute) >= 75).length;
      if (late >= 2)
        add(
          'late',
          '⏰',
          'ラスト15分',
          `ラスト15分で${late}ゴール！最後まで目が離せない`,
          `${late}点`,
          `今季${mine.length}得点のうち${late}点が後半30分以降`,
          '最後の笛まで声援を！',
        );
      const used = new Set();
      const lk = top('lucky');
      if (lk) {
        const s = (lk.display.match(/(\d+勝\d+分\d+敗)/) || [])[1] || '';
        const unbeatenLk = /0敗$/.test(s);
        add(
          'lucky',
          '🍀',
          '勝利の女神',
          unbeatenLk ? `${lk.name}が出れば負けない！` : `${lk.name}が出ると勝つ！`,
          s,
          `出場${(lk.display.match(/出場(\d+)試合/) || [])[1] || ''}試合で${s}`,
          'まずこの名前を探したくなる',
        );
        used.add(lk.name);
      }
      const sorted = id => records.filter(r => r.record === id).sort((a, b) => b.value - a.value);
      const pm = sorted('plusminus').find(r => !used.has(r.name));
      if (pm) {
        add(
          'plusminus',
          '➕',
          '影のMVP',
          `${pm.name}がいると点差が開く！`,
          `${pm.value > 0 ? '+' : ''}${pm.value}`,
          pm.display.replace(/^[+-]?\d+/, '').replace(/[（）]/g, ''),
          '数字が貢献を証明',
        );
        used.add(pm.name);
      }
      const gp =
        sorted('golden_pair').find(r => r.name.split('＆').every(nm => !used.has(nm))) ||
        sorted('golden_pair').find(r => !lk || !r.name.split('＆').includes(lk.name));
      if (gp)
        add(
          'pair',
          '💞',
          '黄金コンビ',
          /0敗/.test(gp.display.split('（')[0])
            ? `${gp.name.replace('＆', '×')}、2人そろえば負けない！`
            : `${gp.name.replace('＆', '×')}、2人そろえば勝ち点が積み上がる！`,
          gp.display.split('（')[0],
          `${gp.display.split('（')[1].replace('）', '')}で${gp.display.split('（')[0]}`,
          'この2人、セットで見たい',
        );

      // ---- もっと話題（試合・ゴール・出場の記録から） ----
      const lastOf = (list, ok) => {
        let c = 0;
        for (let i = list.length - 1; i >= 0 && ok(list[i]); i--) c++;
        return c;
      };
      // 完封
      const cs = ms.filter(m => n(m.ga) === 0),
        csRun = lastOf(ms, m => n(m.ga) === 0);
      if (cs.length >= 2)
        add(
          'cleansheet',
          '🧤',
          '完封',
          csRun >= 2 ? `${csRun}試合連続で完封中！` : `今季${cs.length}試合で完封！`,
          `${cs.length}試合`,
          `失点ゼロの${cs.length}試合は${rec(cs).s}${csRun >= 2 ? `。第${ms[ms.length - csRun].round}節からゴールを割らせていない` : ''}`,
          '守備陣にも大きな拍手を',
        );
      // 連勝
      const wRun = lastOf(ms, m => m.result === '勝');
      let wBest = 0,
        wCur = 0;
      ms.forEach(m => {
        wCur = m.result === '勝' ? wCur + 1 : 0;
        wBest = Math.max(wBest, wCur);
      });
      if (wRun >= 2)
        add(
          'winstreak',
          '🚀',
          '連勝',
          `${wRun}連勝中！止まらないテゲバ`,
          `${wRun}連勝`,
          `第${ms[ms.length - wRun].round}節から勝ち続けている${wBest > wRun ? `。今季の最長は${wBest}連勝` : wRun >= 3 ? '。今季いちばんの連勝' : ''}`,
          '次も勝って記録を伸ばそう',
        );
      // 2点取れば
      const two = rec(ms.filter(m => n(m.gf) >= 2));
      if (two.c >= 2)
        add(
          'twogoals',
          '✌️',
          '2点の法則',
          two.l === 0 && two.c >= 3 ? '2点取れば、もう負けない！' : `2点取れば${two.w}勝！`,
          two.s,
          `2点以上取った${two.c}試合は${two.s}`,
          '2点目のチャントは大きめに',
        );
      // 1点差
      const close = rec(ms.filter(m => Math.abs(n(m.gf) - n(m.ga)) === 1));
      if (close.c >= 2)
        add(
          'close',
          '🤏',
          '1点差ゲーム',
          close.ppg >= 2 && close.c >= 3 ? '1点差の勝負に強い！' : '1点差ゲームの成績',
          close.s,
          `1点差で決着した${close.c}試合は${close.s}`,
          '最後の1点まで声を枯らそう',
        );
      // 先制されても
      const conc = ms.filter(m => m.first_goal === '相手'),
        concR = rec(conc),
        concOk = concR.w + concR.d;
      if (concOk)
        add(
          'comeback',
          '💪',
          '粘り腰',
          `先制されても${concOk}試合で勝ち点をもぎ取った！`,
          `${concOk}試合`,
          `相手に先に決められた${concR.c}試合は${concR.s}`,
          '1点取られてからが本番',
        );
      // ゴールの時間割（前後半それぞれ15分ずつ）
      const mine2 = goals_all.filter(g => g.team === '宮崎');
      const SLOT = ['前半0〜15分', '前半16〜30分', '前半31分〜', '後半0〜15分', '後半16〜30分', '後半31分〜'];
      const slotOf = g => {
        const h2 = /^後半/.test(String(g.time)) || (!/^前半/.test(String(g.time)) && n(g.minute) > 45);
        const t = h2 ? n(g.minute) - 45 : n(g.minute);
        return (h2 ? 3 : 0) + Math.min(2, Math.max(0, Math.floor((t - 1) / 15)));
      };
      const sc = [0, 0, 0, 0, 0, 0];
      mine2.forEach(g => sc[slotOf(g)]++);
      if (mine2.length >= 5) {
        const bi = sc.indexOf(Math.max(...sc));
        add(
          'timezone',
          '🕒',
          'ゴールの時間割',
          `いちばん決めるのは${SLOT[bi]}！`,
          `${sc[bi]}点`,
          SLOT.map((l, i) => `${l} ${sc[i]}点`).join('／'),
          `${SLOT[bi]}は目が離せない`,
        );
      }
      // 最速ゴール
      const fast = [...mine2].sort((a, b) => n(a.minute) - n(b.minute))[0];
      if (fast) {
        const fm = ms.find(m => String(m.round) === String(fast.round));
        const q = mine2.filter(g => slotOf(g) === 0).length;
        add(
          'fastest',
          '⚡',
          '最速ゴール',
          `今季の最速ゴールは${fast.time}！`,
          fast.time.replace(/^前半/, ''),
          `第${fast.round}節${fm ? `の${fm.opponent}戦` : ''}で${fast.scorer}が決めた。開始15分までのゴールは今季${q}点`,
          'キックオフの瞬間から見逃せない',
        );
      }
      // お天気
      // 晴れ＝主な天気が晴れ（「晴」で始まり、雨がない）。「曇り時々晴」は晴れに入れない。雨＝雨が入る（にわか雨をふくむ）
      const sunny = rec(ms.filter(m => /^晴/.test(m.weather) && !/雨/.test(m.weather))),
        rainy = rec(ms.filter(m => /雨/.test(m.weather)));
      if (sunny.c >= 3 && rainy.c >= 2) {
        const s = sunny.ppg >= rainy.ppg;
        add(
          'weather',
          s ? '🌤️' : '☔',
          'お天気と勝敗',
          s ? '晴れたらテゲバ日和！' : '雨の日のテゲバは強い！',
          s ? sunny.s : rainy.s,
          `晴れの日は${sunny.s}、雨（にわか雨をふくむ）の日は${rainy.s}`,
          s ? '日焼け止めを持ってスタジアムへ' : 'カッパを持ってスタジアムへ',
        );
      }
      // ホームの得点力
      const hm = ms.filter(m => m.ha === 'H'),
        am = ms.filter(m => m.ha === 'A'),
        sum = (l, k) => l.reduce((s, m) => s + n(m[k]), 0);
      if (hm.length && am.length && sum(hm, 'gf') / hm.length > sum(am, 'gf') / am.length)
        add(
          'homegoals',
          '🏠',
          'ホームの得点力',
          `ホームでは1試合平均${(sum(hm, 'gf') / hm.length).toFixed(1)}得点！`,
          `${(sum(hm, 'gf') / hm.length).toFixed(1)}点`,
          `ホーム${hm.length}試合で${sum(hm, 'gf')}得点・${sum(hm, 'ga')}失点、アウェイ${am.length}試合で${sum(am, 'gf')}得点・${sum(am, 'ga')}失点`,
          'ゴールの瞬間はホームで見よう',
        );
      // 総力戦
      const usedP = new Set(appearances.map(a => a.name)),
        startP = new Set(appearances.filter(a => n(a.started) === 1).map(a => a.name));
      if (usedP.size)
        add(
          'squad',
          '👥',
          '総力戦',
          `${usedP.size}人が出場！全員で戦う総力戦`,
          `${usedP.size}人`,
          `今季の出場は${usedP.size}人、そのうち先発は${startP.size}人`,
          'ベンチもスタンドも全員で',
        );
      // アシスト
      const ast = players.filter(p => n(p.assists) > 0),
        astMax = Math.max(0, ...ast.map(p => n(p.assists)));
      if (ast.length >= 2) {
        const kings = ast.filter(p => n(p.assists) === astMax).map(p => p.name);
        add(
          'assists',
          '🎁',
          'お膳立て',
          `${ast.length}人がアシスト！ラストパスの名手は${kings.join('・')}`,
          `${astMax}アシスト`,
          `今季のアシストは合わせて${ast.reduce((s, p) => s + n(p.assists), 0)}本。${ast.length}人がゴールをお膳立て`,
          'ゴールの前のパスにも拍手を',
        );
      }
      // シュート数
      const sf = sum(ms, 'shots_for'),
        sa = sum(ms, 'shots_against');
      if (sf > sa && ms.length)
        add(
          'shots',
          '🎯',
          '打ち勝つ',
          `シュート数で相手を${sf - sa}本上回る！`,
          `${sf}本`,
          `1試合平均${(sf / ms.length).toFixed(1)}本（相手は${(sa / ms.length).toFixed(1)}本）`,
          '打てば入る、打たなきゃ入らない',
        );
      // 応援のひとことは日ごとに切りかえる（src/data/cheers.csv。ないものは上の文のまま）
      return T.map((t, i) => {
        const cheer = cheerOf('t', t.id, t.cheer);
        return {
          ...t,
          cheer,
          order: i + 1,
          post: `${t.headline}\n${t.sub}\n${cheer}\n#テゲバジャーロ宮崎 #テゲバ #テゲスタ`,
        };
      });
    },
  });
}
