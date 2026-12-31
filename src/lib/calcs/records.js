// 個人のランキング（ランキングのページの全部の表）。題名・説明・出典は ../meta.js の RECORDS にある
import { cleanSheets } from '../cleansheets.js';
import { LAB_UPTO } from './season.js';
import { miyazakiPath, teamCount } from './profiles.js';

export function defineRecords(define) {
  define('records', {
    inputs: [
      'players',
      'goals',
      'matches',
      'ages',
      'cbp',
      'xg',
      'pass_pairs',
      'suspension',
      'profiles',
      'appearances',
      'goals_all',
    ],
    title: '個人記録ランキング',
    description:
      '試合結果・ゴール一覧・選手データから、連続ゴール・決勝ゴール・先制ゴール・時間帯別ゴール・出場時間などの記録を選手ごとに出す。決勝ゴール＝勝った試合で宮崎の（相手の得点＋1）点目。稼いだ勝ち点＝そのゴールがなければ失っていた勝ち点（1点差勝利の得点は2、1-1など同点の得点は1）。',
    fn: (players, goals, matches, ages, cbp, xg, pass_pairs, suspension, profiles, appearances, goals_all) => {
      const n = v => Number(v) || 0;
      const ms = [...matches].sort((a, b) => n(a.round) - n(b.round));
      const R = ms.length;
      const gs = [...goals].sort((a, b) => n(a.round) - n(b.round) || n(a.minute) - n(b.minute));
      // GK は1人がフル出場し続けることが多く、出場時間やチーム成績の比較では有利になりすぎるため、
      // 出場時間系・チーム貢献系のランキングから外し、GK同士の「守護神」で別に比べる
      const posOf = {};
      players.forEach(p => {
        posOf[p.name] = p.pos;
      });
      profiles.forEach(p => {
        posOf[p.name] = posOf[p.name] || p.pos;
      });
      const isGK = nm => posOf[nm] === 'GK';
      const byRound = {};
      gs.forEach(g => {
        (byRound[String(g.round)] = byRound[String(g.round)] || []).push(g);
      });
      const haOf = {};
      ms.forEach(m => {
        haOf[String(m.round)] = m.ha;
      });
      const out = [];
      const add = (record, name, value, display) =>
        out.push({ rid: record + ':' + name, record, name, value, display });
      const countBy = list => {
        const c = {};
        list.forEach(s => {
          c[s] = (c[s] || 0) + 1;
        });
        return c;
      };
      const addCounts = (record, list, unit) =>
        Object.entries(countBy(list)).forEach(([nm, c]) => add(record, nm, c, c + unit));

      [...new Set(gs.map(g => g.scorer))].forEach(s => {
        let cur = 0,
          best = 0,
          st = 0,
          bs = 0,
          be = 0;
        ms.forEach(m => {
          if ((byRound[String(m.round)] || []).some(g => g.scorer === s)) {
            if (cur === 0) st = n(m.round);
            cur++;
            if (cur > best) {
              best = cur;
              bs = st;
              be = n(m.round);
            }
          } else cur = 0;
        });
        const lastRound = ms.length ? n(ms[ms.length - 1].round) : 0;
        const bestLive = cur > 0 && be === lastRound && cur === best; // the record streak itself is still going
        let disp = `${best}試合連続（第${bs}〜${be}節）` + (bestLive ? '・継続中' : '');
        if (!bestLive && cur >= 2) disp += `／第${st}節から再び${cur}試合連続で継続中`;
        if (best >= 2) add('streak', s, best, disp);
      });
      // 決勝点＝相手の得点より1点多くなったゴール（相手の得点が2なら、宮崎の3点目）。goals.csv に宮崎の全得点が順に入っている前提
      addCounts(
        'winner',
        ms
          .filter(m => m.result === '勝')
          .map(m => ((byRound[String(m.round)] || [])[n(m.ga)] || {}).scorer)
          .filter(Boolean),
        '点',
      );
      addCounts(
        'opener',
        ms
          .filter(m => m.first_goal === '宮崎')
          .map(m => ((byRound[String(m.round)] || [])[0] || {}).scorer)
          .filter(Boolean),
        '回',
      );
      const wins = new Set(ms.filter(m => m.result === '勝').map(m => String(m.round)));
      addCounts(
        'win_contrib',
        gs.filter(g => wins.has(String(g.round))).map(g => g.scorer),
        '点',
      );
      addCounts(
        'early',
        gs.filter(g => n(g.minute) <= 15).map(g => g.scorer),
        '点',
      );
      addCounts(
        'late',
        gs.filter(g => n(g.minute) >= 75).map(g => g.scorer),
        '点',
      );
      addCounts(
        'home_hero',
        gs.filter(g => haOf[String(g.round)] === 'H').map(g => g.scorer),
        '点',
      );
      addCounts(
        'away_hero',
        gs.filter(g => haOf[String(g.round)] === 'A').map(g => g.scorer),
        '点',
      );

      const ageOf = {};
      ages.forEach(a => {
        ageOf[a.name] = a.age;
      });
      players.forEach(p => {
        const m = n(p.minutes),
          g = n(p.goals),
          a = n(p.assists);
        if (g + a > 0) add('ga', p.name, g + a, `${g + a}（${g}得点・${a}アシスト）`);
        if (m > 0 && !isGK(p.name))
          add('iron', p.name, m, `${m.toLocaleString()}分（出場率${Math.round((m / (R * 90)) * 100)}%）`);
        // off=99 は「試合終了まで出場」の印
        const full = appearances.filter(a => a.name === p.name && n(a.started) === 1 && String(a.off) === '99').length;
        if (full > 0 && !isGK(p.name)) add('full90', p.name, full, `${full}試合（先発${n(p.starts)}試合のうち）`);
        if (n(p.apps) === R && R > 0 && !isGK(p.name))
          add('allgames', p.name, n(p.starts), `先発${n(p.starts)}試合（全${R}試合に出場）`);
        if (g >= 2) add('per_goal', p.name, Math.round(m / g), `${Math.round(m / g)}分に1点`);
        // 並べかえ用の数：途中出場の回数が先、同じ回数なら得点の多い順（得点が100未満の前提で ×100）
        if (n(p.subs) > 0) add('super_sub', p.name, n(p.subs) * 100 + g, `途中出場${n(p.subs)}回（${g}得点）`);
        if (ageOf[p.name] !== '' && ageOf[p.name] != null && n(ageOf[p.name]) <= 23 && m > 0 && !isGK(p.name))
          add('young', p.name, m, `${m.toLocaleString()}分（${ageOf[p.name]}歳）`);
        if (n(p.shots) > 0) add('shooter', p.name, n(p.shots), `${n(p.shots)}本`);
        // 決定力：シュート（Football LAB）が第 LAB_UPTO.players 節までなので、得点も同じ節までで割る
        const gLab = gs.filter(x => x.scorer === p.name && n(x.round) <= LAB_UPTO.players).length;
        if (n(p.shots) >= 10) add('finisher', p.name, gLab / n(p.shots), `${((gLab / n(p.shots)) * 100).toFixed(1)}%`);
        if (n(p.last_passes) > 0) add('creator', p.name, n(p.last_passes), `${n(p.last_passes)}本`);
      });
      xg.forEach(x => {
        const d = n(x.goals) - n(x.xg);
        add('xg_over', x.name, d, `${d >= 0 ? '+' : ''}${d.toFixed(1)}点`);
      });
      cbp.forEach(c => {
        if (n(c.win) > 0) add('ball', c.name, n(c.win), '奪取ポイント');
      });
      // Football LAB のプレー指標（CBP）の項目別。GK は守備の値が大きくなりやすいので外す
      cbp
        .filter(c => c.pos !== 'GK')
        .forEach(c => {
          if (n(c.dribble) > 0) add('dribble', c.name, n(c.dribble), 'ドリブルポイント');
          if (n(c.cross) > 0) add('cross', c.name, n(c.cross), 'クロスポイント');
          if (n(c.defense) > 0) add('defense', c.name, n(c.defense), '守備ポイント');
        });
      pass_pairs.forEach(p => add('combo', `${p.from} → ${p.to}`, n(p.count), `${n(p.count)}本`));
      suspension.forEach(s => {
        if (n(s.yellow_counted) > 0)
          add(
            'reach',
            s.name,
            n(s.yellow_counted),
            n(s.yellow_counted) >= 3 ? `累積${n(s.yellow_counted)}枚（次で出場停止）` : `累積${n(s.yellow_counted)}枚`,
          );
      });

      // 稼いだ勝ち点：そのゴールがなければ失っていた勝ち点
      const pts = {};
      ms.forEach(m => {
        const d = n(m.gf) - n(m.ga);
        const lost = d === 1 ? 2 : d === 0 && n(m.gf) > 0 ? 1 : 0;
        if (lost)
          (byRound[String(m.round)] || []).forEach(g => {
            pts[g.scorer] = (pts[g.scorer] || 0) + lost;
          });
      });
      const teamPts = ms.reduce((s, m) => s + (m.result === '勝' ? 3 : m.result === '分' ? 1 : 0), 0);
      Object.entries(pts).forEach(([nm, v]) =>
        add('points', nm, v, `勝ち点${v}（チームの${Math.round((v / teamPts) * 100)}%）`),
      );

      // ゴールを決めた試合の成績（不敗神話）
      const scoredRounds = {};
      gs.forEach(g => {
        (scoredRounds[g.scorer] = scoredRounds[g.scorer] || new Set()).add(String(g.round));
      });
      Object.entries(scoredRounds).forEach(([nm, set]) => {
        const list = ms.filter(m => set.has(String(m.round)));
        if (list.length < 2) return;
        const w = list.filter(m => m.result === '勝').length,
          d = list.filter(m => m.result === '分').length,
          l = list.length - w - d;
        const ppg = (w * 3 + d) / list.length;
        // 並べかえ用の数：平均勝ち点（小数2けた）が先、同じなら試合数の多い順。下の lucky・starter・golden_pair も同じ
        add(
          'scored_record',
          nm,
          Math.round(ppg * 100) * 100 + list.length,
          `${w}勝${d}分${l}敗（ゴールを決めた${list.length}試合）`,
        );
      });

      // 後半のゴール、チーム得点に占める割合
      addCounts(
        'second_half',
        gs.filter(g => String(g.time).startsWith('後半')).map(g => g.scorer),
        '点',
      );
      const teamGoals = gs.length;
      Object.entries(countBy(gs.map(g => g.scorer))).forEach(([nm, c]) =>
        add('share', nm, c / teamGoals, `${Math.round((c / teamGoals) * 100)}%（${teamGoals}点中${c}点）`),
      );

      // 90分あたり
      players.forEach(p => {
        const m = n(p.minutes);
        if (m < 300) return;
        const ga = n(p.goals) + n(p.assists);
        if (ga > 0) add('ga90', p.name, (ga / m) * 90, `90分あたり${((ga / m) * 90).toFixed(2)}`);
        // シュート意欲：シュート（Football LAB）が第 LAB_UPTO.players 節までなので、出場時間も同じ節までで割る
        const mLab = appearances
          .filter(a => a.name === p.name && n(a.round) <= LAB_UPTO.players)
          .reduce((s, a) => s + n(a.minutes), 0);
        if (n(p.shots) > 0 && mLab >= 300)
          add('shot90', p.name, (n(p.shots) / mLab) * 90, `90分あたり${((n(p.shots) / mLab) * 90).toFixed(1)}本`);
        if (n(p.yellow) === 0 && n(p.red) === 0 && !isGK(p.name))
          add('clean', p.name, m, `${m.toLocaleString()}分（警告ゼロ）`);
        if (ageOf[p.name] !== '' && ageOf[p.name] != null && n(ageOf[p.name]) >= 28 && !isGK(p.name))
          add('veteran', p.name, m, `${m.toLocaleString()}分（${ageOf[p.name]}歳）`);
      });

      // シュート1本の質（xG÷シュート）
      const shotsOf = {};
      players.forEach(p => {
        shotsOf[p.name] = n(p.shots);
      });
      // ゴール期待値とシュートの時点がそろっているときだけ（ちがう節どうしで割らない）
      if (LAB_UPTO.xg === LAB_UPTO.players)
        xg.forEach(x => {
          const sh = shotsOf[x.name];
          if (sh >= 5) add('chance_q', x.name, n(x.xg) / sh, `1本あたり${(n(x.xg) / sh).toFixed(2)}`);
        });

      // パス回しの中心
      const hub = {};
      pass_pairs.forEach(p => {
        [p.from, p.to].forEach(nm => {
          hub[nm] = (hub[nm] || 0) + n(p.count);
        });
      });
      Object.entries(hub).forEach(([nm, v]) => add('hub', nm, v, `${v}本（よくつながるパス上位10組への関与）`));

      // トリビア
      // 都道府県庁のあたりの緯度・経度。ここにない出身地の選手は、距離のランキングに出ない
      const LL = {
        北海道: [43.06, 141.35],
        青森: [40.82, 140.74],
        宮城: [38.27, 140.87],
        東京: [35.69, 139.69],
        神奈川: [35.45, 139.64],
        千葉: [35.61, 140.12],
        埼玉: [35.86, 139.65],
        栃木: [36.57, 139.88],
        群馬: [36.39, 139.06],
        茨城: [36.34, 140.45],
        新潟: [37.9, 139.02],
        静岡: [34.98, 138.38],
        愛知: [35.18, 136.91],
        京都: [35.02, 135.76],
        大阪: [34.69, 135.52],
        兵庫: [34.69, 135.18],
        奈良: [34.69, 135.83],
        広島: [34.4, 132.46],
        山口: [34.19, 131.47],
        福岡: [33.61, 130.42],
        佐賀: [33.25, 130.3],
        長崎: [32.74, 129.87],
        熊本: [32.79, 130.74],
        大分: [33.24, 131.61],
        宮崎: [31.91, 131.42],
        鹿児島: [31.56, 130.56],
        沖縄: [26.21, 127.68],
      };
      const km = (a, b) => {
        const r = Math.PI / 180,
          x =
            Math.sin(((b[0] - a[0]) * r) / 2) ** 2 +
            Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2;
        return 2 * 6371 * Math.asin(Math.sqrt(x));
      };
      profiles.forEach(p => {
        if (LL[p.birthplace]) {
          const d = Math.round(km(LL[p.birthplace], LL['宮崎']) / 10) * 10;
          add('distance', p.name, d, `約${d.toLocaleString()}km（${p.birthplace}から）`);
        }
        const steps = String(p.career || '')
          .split('→')
          .map(s => s.trim())
          .filter(Boolean);
        const tc = teamCount(p.career);
        if (tc) add('career_len', p.name, tc, `${tc}チーム・学校`);
        const mp = miyazakiPath(p.career);
        if (mp.kind === 'loan_to_perm')
          add('chose', p.name, mp.loans, `期限付き${mp.loans}シーズン（そのあと完全移籍）`);
        if (mp.kind === 'return') add('returnee', p.name, 1, '以前にも在籍');
        if (n(p.height) > 0) add('tall', p.name, n(p.height), `${n(p.height)}cm`);
      });

      // ---- 出場記録×試合結果×全ゴールから ----
      const resOf = {};
      ms.forEach(m => {
        resOf[String(m.round)] = m.result;
      });
      const allByRound = {};
      [...goals_all]
        .sort((a, b) => n(a.round) - n(b.round) || n(a.minute) - n(b.minute))
        .forEach(g => {
          (allByRound[String(g.round)] = allByRound[String(g.round)] || []).push(g);
        });
      const rec3 = list => {
        const w = list.filter(r => r === '勝').length,
          d = list.filter(r => r === '分').length;
        return { w, d, l: list.length - w - d, ppg: list.length ? (w * 3 + d) / list.length : 0 };
      };
      const csOf = cleanSheets(appearances, goals_all, isGK);
      const byPlayer = {};
      appearances.forEach(a => {
        (byPlayer[a.name] = byPlayer[a.name] || []).push(a);
      });
      Object.entries(byPlayer).forEach(([nm, list]) => {
        if (isGK(nm)) {
          // 守護神：GKだけで、ピッチにいた時間の90分あたり失点を比べる
          let ga = 0,
            mins = 0;
          list.forEach(a => {
            mins += n(a.minutes);
            const c = (allByRound[String(a.round)] || []).filter(
              g => g.team !== '宮崎' && n(g.minute) >= n(a.on) && n(g.minute) <= n(a.off),
            ).length;
            ga += c;
          });
          if (mins >= 180)
            add(
              'keeper',
              nm,
              (ga / mins) * 90,
              `90分あたり失点${((ga / mins) * 90).toFixed(2)}（出場${list.length}試合・クリーンシート${csOf.get(nm) || 0}試合）`,
            );
          return;
        }
        const all = rec3(list.map(a => resOf[String(a.round)]));
        if (list.length >= 5)
          add(
            'lucky',
            nm,
            Math.round(all.ppg * 100) * 100 + list.length,
            `${all.w}勝${all.d}分${all.l}敗（出場${list.length}試合）`,
          );
        const st = list.filter(a => n(a.started) === 1);
        const s = rec3(st.map(a => resOf[String(a.round)]));
        if (st.length >= 5)
          add(
            'starter',
            nm,
            Math.round(s.ppg * 100) * 100 + st.length,
            `${s.w}勝${s.d}分${s.l}敗（先発${st.length}試合）`,
          );
        let gf = 0,
          ga = 0,
          mins = 0,
          subGf = 0;
        list.forEach(a => {
          mins += n(a.minutes);
          (allByRound[String(a.round)] || []).forEach(g => {
            const t = n(g.minute);
            // 交代と同じ分のゴールは、入った選手・出た選手の両方に数える
            if (t >= n(a.on) && t <= n(a.off)) {
              if (g.team === '宮崎') {
                gf++;
                if (n(a.started) === 0) subGf++;
              } else ga++;
            }
          });
        });
        if (mins >= 300) {
          const d = gf - ga;
          add('plusminus', nm, d, `${d > 0 ? '+' : ''}${d}（ピッチにいる間 得点${gf}・失点${ga}）`);
          if (mins >= 450) add('wall', nm, (ga / mins) * 90, `90分あたり失点${((ga / mins) * 90).toFixed(2)}`);
        }
        if (subGf > 0) add('impact', nm, subGf, `${subGf}得点（途中出場してピッチにいた間のチームの得点）`);
      });
      // 先発同時出場コンビ
      const startersBy = {};
      appearances
        .filter(a => n(a.started) === 1)
        .forEach(a => {
          (startersBy[String(a.round)] = startersBy[String(a.round)] || []).push(a.name);
        });
      const pairs = {};
      Object.entries(startersBy).forEach(([r, names]) => {
        const s = [...names].sort();
        for (let i = 0; i < s.length; i++)
          for (let j = i + 1; j < s.length; j++) {
            const k = s[i] + '＆' + s[j];
            (pairs[k] = pairs[k] || []).push(resOf[r]);
          }
      });
      Object.entries(pairs).forEach(([k, list]) => {
        if (list.length < 6 || k.split('＆').some(isGK)) return;
        const r = rec3(list);
        add(
          'golden_pair',
          k,
          Math.round(r.ppg * 100) * 100 + list.length,
          `${r.w}勝${r.d}分${r.l}敗（一緒に先発${list.length}試合）`,
        );
      });
      // 試合の流れを変えたゴール
      Object.values(allByRound).forEach(list => {
        let us = 0,
          them = 0;
        list.forEach(g => {
          if (g.team === '宮崎') {
            if (us === them) add('go_ahead_raw', g.scorer, 1, '');
            if (us === them - 1) add('equalizer_raw', g.scorer, 1, '');
            us++;
          } else them++;
        });
      });
      ['go_ahead', 'equalizer'].forEach(id => {
        const raw = out.filter(o => o.record === id + '_raw');
        Object.entries(countBy(raw.map(o => o.name))).forEach(([nm, c]) => add(id, nm, c, c + '点'));
      });
      return out.filter(o => !o.record.endsWith('_raw'));
    },
  });
}
