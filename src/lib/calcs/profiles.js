// 選手のプロフィール（年齢・出身地・母校・経歴）から出すもの：選手ページのチームデータ

// 経歴から宮崎との関係を読む。経歴は「宮崎に来る直前まで」の並び。
// 期限付き移籍の「宮崎 → 元のクラブ」は形式上の戻りなので、同じクラブにはさまれた宮崎は「期限付き」と判断する。
export function miyazakiPath(career) {
  const st = String(career || '')
    .split('→')
    .map(s => s.trim())
    .filter(Boolean);
  const idx = st.map((s, i) => (s === 'テゲバジャーロ宮崎' ? i : -1)).filter(i => i >= 0);
  if (!idx.length) return { kind: '', steps: st };
  const loanOnly =
    idx.every(i => i > 0 && i < st.length - 1 && st[i - 1] === st[i + 1]) &&
    st[idx[idx.length - 1] + 1] === st[st.length - 1];
  return { kind: loanOnly ? 'loan_to_perm' : 'return', steps: st, loans: idx.length };
}
// 所属チーム・学校の数（期限付き移籍の行き来で同じチームを二重に数えない）
export const teamCount = career =>
  new Set(
    String(career || '')
      .split('→')
      .map(s => s.trim())
      .filter(Boolean),
  ).size;

/** define：計算を登録する関数（../calcs.js）。asOf：年齢を数える基準日（YYYY-MM-DD） */
export function defineProfiles(define, asOf) {
  define('ages', {
    inputs: ['profiles'],
    title: '年齢',
    description: '生年月日から基準日（asOf）時点の満年齢を出す。',
    fn: profiles =>
      profiles.map(p => {
        if (!p.birth) return { name: p.name, age: '' };
        const [y, m, d] = p.birth.split('-').map(Number),
          [ty, tm, td] = asOf.split('-').map(Number);
        return { name: p.name, age: ty - y - (tm < m || (tm === m && td < d) ? 1 : 0) };
      }),
  });
  define('roots', {
    inputs: ['profiles', 'ages'],
    title: '経歴のまとめ',
    description:
      '大学を経た選手、高校・ユース欄がJクラブのユース/U-18の選手、九州7県と宮崎県の出身者を数え、平均年齢を出す。',
    fn: (profiles, ages) => {
      const kyushu = ['福岡', '佐賀', '長崎', '熊本', '大分', '宮崎', '鹿児島'];
      const a = ages.filter(x => x.age !== '').map(x => Number(x.age));
      return [
        {
          total: profiles.length,
          univ: profiles.filter(p => p.university).length,
          academy: profiles.filter(p => /ユース|U-18/.test(p.hs_or_youth)).length,
          kyushu: profiles.filter(p => kyushu.includes(p.birthplace)).length,
          miyazaki: profiles.filter(p => p.birthplace === '宮崎').length,
          avg_age: a.length ? (a.reduce((s, x) => s + x, 0) / a.length).toFixed(1) + '歳' : '',
        },
      ];
    },
  });
  define('roots_facts', {
    inputs: ['profiles', 'ages'],
    title: 'チームデータトピック',
    description:
      '選手プロフィール（生年月日・身長・出身地・高校/ユース・大学・経歴）から、ポストしたくなる背景トピックを作る。年齢は基準日（asOf）時点。',
    fn: (profiles, ages) => {
      const F = [];
      const add = (id, icon, label, headline, big, sub, cheer) =>
        F.push({
          id,
          icon,
          label,
          headline,
          big,
          sub,
          cheer,
          post: `${headline}\n${sub}\n${cheer}\n#テゲバジャーロ宮崎 #テゲバ #テゲスタ`,
        });
      const N = profiles.length;
      const ageOf = Object.fromEntries(ages.map(a => [a.name, a.age]));
      const kyushu = ['福岡', '佐賀', '長崎', '熊本', '大分', '宮崎', '鹿児島'];
      const avg = l => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0);
      const names = l => l.map(p => p.name).join('・');

      const univ = profiles.filter(p => p.university);
      const direct = univ.filter(p => String(p.career).trim().endsWith(p.university));
      if (univ.length)
        add(
          'univ',
          'cap',
          '大学経由',
          `大学経由のプロが${univ.length}人！`,
          `${univ.length}人`,
          `在籍${N}人中${univ.length}人。うち${direct.length}人は大学からテゲバでプロへ`,
          '4年間の成果を宮崎で',
        );

      const ac = profiles.filter(p => /ユース|U-18/.test(p.hs_or_youth));
      if (ac.length)
        add(
          'academy',
          'sprout',
          'アカデミー育ち',
          `Jクラブのアカデミー育ちが${ac.length}人`,
          `${ac.length}人`,
          `ユース・U-18で育った選手：${names(ac)}`,
          '磨いた技を宮崎で披露中',
        );

      const pref = {};
      profiles.forEach(p => {
        if (p.birthplace) (pref[p.birthplace] = pref[p.birthplace] || []).push(p);
      });
      const np = Object.keys(pref).length,
        mx = Math.max(...Object.values(pref).map(l => l.length));
      const topP = Object.keys(pref).filter(k => pref[k].length === mx);
      if (np)
        add(
          'prefs',
          'compass',
          '全国から集結',
          `全国${np}都道府県から宮崎に集結！`,
          `${np}都道府県`,
          `最多は${topP.join('・')}出身の${mx}人ずつ`,
          'ロッカールームは方言だらけ？',
        );

      const ky = profiles.filter(p => kyushu.includes(p.birthplace)),
        mz = pref['宮崎'] || [];
      if (ky.length)
        add(
          'kyushu',
          'pin',
          '九州・宮崎出身',
          mz.length ? `宮崎出身は${names(mz)}！` : `九州出身は${ky.length}人`,
          `${ky.length}人`,
          `九州出身は${ky.length}人（${names(ky)}）`,
          '地元の星に大声援を',
        );

      const withAge = profiles.filter(p => ageOf[p.name] !== '' && ageOf[p.name] != null);
      if (withAge.length) {
        const srt = [...withAge].sort((a, b) => ageOf[a.name] - ageOf[b.name]);
        const yg = srt[0],
          od = srt[srt.length - 1];
        add(
          'age',
          'cake',
          '平均年齢',
          `今季のテゲバは平均${avg(withAge.map(p => Number(ageOf[p.name]))).toFixed(1)}歳！`,
          `${avg(withAge.map(p => Number(ageOf[p.name]))).toFixed(1)}歳`,
          `最年少は${yg.name}（${ageOf[yg.name]}歳）、最年長は${od.name}（${ageOf[od.name]}歳）`,
          '若さも経験もそろうチーム',
        );
      }
      const y2k = profiles.filter(p => p.birth && p.birth >= '2000');
      if (y2k.length)
        add(
          'y2k',
          'balloon',
          '2000年代生まれ',
          `2000年以降生まれが${y2k.length}人！`,
          `${y2k.length}人`,
          `在籍${N}人中${y2k.length}人。伸び盛りがそろう`,
          '伸びしろしかない',
        );

      const hp = pos => profiles.filter(p => p.pos === pos && p.height).map(p => Number(p.height));
      const tall = profiles.filter(p => Number(p.height) >= 185);
      if (hp('GK').length)
        add(
          'height',
          'tower',
          '高さ',
          `GK陣は平均${avg(hp('GK')).toFixed(1)}cm！`,
          `${avg(hp('GK')).toFixed(1)}cm`,
          `FW陣も平均${avg(hp('FW')).toFixed(1)}cm。185cm以上の選手が${tall.length}人`,
          'ゴール前の景色、高め',
        );

      const teams = profiles.map(p => teamCount(p.career)).filter(Boolean);
      const most = [...profiles].sort((a, b) => teamCount(b.career) - teamCount(a.career))[0];
      if (teams.length)
        add(
          'career',
          'suitcase',
          '歩んできた道',
          `平均${avg(teams).toFixed(1)}チームを経て、宮崎へ`,
          `${avg(teams).toFixed(1)}チーム`,
          `いちばん多いのは${most.name}の${teamCount(most.career)}チーム（少年団・学校を含む）`,
          'いろんな道の合流地点が宮崎',
        );

      const chose = profiles.filter(p => miyazakiPath(p.career).kind === 'loan_to_perm');
      if (chose.length)
        add(
          'chose',
          'hearts',
          '宮崎を選んだ男たち',
          `期限付きから完全移籍で残った選手が${chose.length}人！`,
          `${chose.length}人`,
          `${names(chose)}`,
          '宮崎を選んでくれてありがとう',
        );
      const back = profiles.filter(p => miyazakiPath(p.career).kind === 'return');
      if (back.length)
        add(
          'returnee',
          'uturn',
          'おかえり組',
          `宮崎に帰ってきた選手が${back.length}人！`,
          `${back.length}人`,
          `${names(back)}`,
          'おかえり、待ってました',
        );

      const g = new Map();
      for (const p of profiles)
        for (const sc of [p.hs_or_youth, p.university]) {
          if (!sc) continue;
          if (!g.has(sc)) g.set(sc, []);
          g.get(sc).push(p.name);
        }
      const links = [...g.entries()].filter(([, l]) => l.length >= 2);
      if (links.length)
        add(
          'schoolmates',
          'link',
          '同じ学校の仲間',
          `同じ学校・ユース出身の仲間が${links.length}組！`,
          `${links.length}組`,
          links
            .slice(0, 2)
            .map(([sc, l]) => `${sc}（${l.join('・')}）`)
            .join('、') + (links.length > 2 ? 'など' : ''),
          '同窓会、ピッチで開催中',
        );

      // ---- もっとチームデータ（プロフィールから） ----
      const hh = profiles.filter(p => Number(p.height)).sort((a, b) => Number(b.height) - Number(a.height));
      if (hh.length >= 2) {
        const t1 = hh[0],
          t2 = hh[hh.length - 1];
        add(
          'heightgap',
          'tower',
          '身長差',
          `いちばん高い選手と小柄な選手の差は${Number(t1.height) - Number(t2.height)}cm！`,
          `${Number(t1.height) - Number(t2.height)}cm`,
          `いちばん高いのは${t1.name}（${t1.height}cm）、いちばん小柄なのは${t2.name}（${t2.height}cm）。チームの平均は${avg(hh.map(p => Number(p.height))).toFixed(1)}cm`,
          '高さも小回りもそろってる',
        );
      }
      const cnt = key => {
        const o = {};
        profiles.forEach(p => {
          const k = key(p);
          if (k) o[k] = (o[k] || 0) + 1;
        });
        const mx = Math.max(0, ...Object.values(o));
        return {
          mx,
          keys: Object.keys(o)
            .filter(k => o[k] === mx)
            .sort((a, b) => Number(a) - Number(b)),
        };
      };
      const bm = cnt(p => (p.birth ? String(Number(p.birth.slice(5, 7))) : ''));
      if (bm.mx >= 2)
        add(
          'birthmonth',
          'cake',
          '誕生月',
          `いちばん多い誕生月は${bm.keys.join('・')}月！`,
          `${bm.mx}人${bm.keys.length > 1 ? 'ずつ' : ''}`,
          bm.keys.length === 1
            ? `${bm.keys[0]}月生まれ：${profiles
                .filter(p => p.birth && Number(p.birth.slice(5, 7)) === Number(bm.keys[0]))
                .map(p => p.name)
                .join('・')}`
            : `${bm.keys.join('月・')}月に${bm.mx}人ずつ。在籍${N}人の誕生月をかぞえると、この${bm.keys.length}か月が同点で最多`,
          'お祝いポストの準備を',
        );
      const by = cnt(p => (p.birth ? p.birth.slice(0, 4) : ''));
      if (by.mx >= 3)
        add(
          'birthyear',
          'balloon',
          '同い年',
          `${by.keys.join('年・')}年生まれが${by.mx}人${by.keys.length > 1 ? 'ずつ' : ''}！`,
          `${by.mx}人`,
          by.keys.length <= 2
            ? by.keys
                .map(
                  k =>
                    `${k}年生まれ：${profiles
                      .filter(p => p.birth && p.birth.startsWith(k))
                      .map(p => p.name)
                      .join('・')}`,
                )
                .join('／')
            : `在籍${N}人の生まれ年をかぞえると、${by.keys.join('年・')}年が同点で最多`,
          '同学年トーク、聞いてみたい',
        );
      const PO = ['GK', 'DF', 'MF', 'FW'],
        pc = PO.map(p => profiles.filter(x => x.pos === p).length);
      if (N) {
        const mi = pc.indexOf(Math.max(...pc));
        add(
          'posmix',
          'network',
          'ポジションの顔ぶれ',
          `いちばん層が厚いのは${PO[mi]}の${pc[mi]}人！`,
          `${pc[mi]}人`,
          PO.map((p, i) => `${p} ${pc[i]}人`).join('／') + `（在籍${N}人）`,
          'ポジション争いも見どころ',
        );
      }
      return F.map((f, i) => ({ ...f, order: i + 1 }));
    },
  });
  define('school_links', {
    inputs: ['profiles'],
    title: '同じ母校・ユース出身',
    description: '高校・ユース欄と大学欄が同じ選手を集め、2人以上いるものを並べる。',
    fn: profiles => {
      const g = new Map();
      for (const p of profiles)
        for (const s of [p.hs_or_youth, p.university]) {
          if (!s) continue;
          if (!g.has(s)) g.set(s, []);
          g.get(s).push(p.name);
        }
      return [...g]
        .filter(([, v]) => v.length > 1)
        .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'ja'))
        .map(([school, v]) => ({ school, members: v.join('、'), count: v.length }));
    },
  });
  define('prefs', {
    inputs: ['profiles'],
    title: '出身地別の人数',
    description: '出身地（都道府県）ごとに選手を数える。',
    fn: profiles => {
      const c = {};
      for (const p of profiles) if (p.birthplace) c[p.birthplace] = (c[p.birthplace] || 0) + 1;
      return Object.entries(c)
        .sort((a, b) => b[1] - a[1])
        .map(([pref, n]) => ({ pref, n }));
    },
  });
}
