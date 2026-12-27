-- テゲサポカードの表（docs/card.md）。何度流しても同じ（今ある中身は消えない）
CREATE TABLE IF NOT EXISTS cards (
  id          TEXT PRIMARY KEY,               -- でたらめな番号。QR にも画面にも出さない
  data        TEXT NOT NULL,                  -- 自分のカードの中身（JSON。版の番号 v 入り）
  status      TEXT NOT NULL DEFAULT 'ok',     -- ok / stopped（運営が止めた）
  rid         TEXT NOT NULL,                  -- 報告番号（交換用QRから）
  srid        TEXT NOT NULL,                  -- 報告番号（SNS用QRから）
  rev         INTEGER NOT NULL DEFAULT 1,     -- 変わるたびに増える番号。端末の番号と同じなら、何も読み直さない
  card_rev    INTEGER NOT NULL DEFAULT 1,     -- カードの中身が最後に変わったときの番号
  fn          INTEGER NOT NULL DEFAULT 0,     -- 友達の枚数（数え直さないように持っておく）
  sync_n      INTEGER NOT NULL DEFAULT 0,     -- 今日の保存の回数（カードごとの上限）
  created_day TEXT NOT NULL,
  used_day    TEXT NOT NULL                   -- 最後に使った日。2年たったら消す
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS cards_rid ON cards (rid);
CREATE INDEX IF NOT EXISTS cards_srid ON cards (srid);
-- パスキーの公開鍵（顔や指紋の情報は届かない）
CREATE TABLE IF NOT EXISTS card_keys (
  id      TEXT PRIMARY KEY,
  card_id TEXT NOT NULL,
  rp_id   TEXT NOT NULL,                      -- どのドメインで作った鍵か
  alg     INTEGER NOT NULL,
  jwk     TEXT NOT NULL,
  count   INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS card_keys_card ON card_keys (card_id);
-- 開いているしるし。合言葉そのものは置かず、ハッシュだけ
CREATE TABLE IF NOT EXISTS card_sessions (hash TEXT PRIMARY KEY, card_id TEXT NOT NULL, key_id TEXT NOT NULL DEFAULT '', expires_at TEXT NOT NULL) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS card_sessions_card ON card_sessions (card_id);
-- 使い終わったチャレンジ（2回目を断るため。5分で用がなくなり、毎日消す）
CREATE TABLE IF NOT EXISTS card_used (hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL) WITHOUT ROWID;
-- 友達のカード（交換した日の写しと、自分用メモ）。fk は2人の組から作ったしるしで、相手のカードの番号ではない
-- 消したときは中身を空にして gone = 1 だけ残す（ほかのスマホにも「消えた」と伝えるため。半年で行ごと消す）
CREATE TABLE IF NOT EXISTS card_friends (
  card_id TEXT NOT NULL,
  fk      TEXT NOT NULL,
  data    TEXT NOT NULL,
  rev     INTEGER NOT NULL,
  gone    INTEGER NOT NULL DEFAULT 0,
  day     TEXT NOT NULL,
  PRIMARY KEY (card_id, fk)
) WITHOUT ROWID;
-- 「別のスマホに移す」QR の合言葉（ハッシュ）。カードごとに1つだけ・1回使うか10分たつと使えない
CREATE TABLE IF NOT EXISTS card_moves (card_id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL) WITHOUT ROWID;
-- 回数の上限。回線（IP）は日ごとに変わる鍵でハッシュにした値だけ。2日で消す
CREATE TABLE IF NOT EXISTS card_counts (day TEXT NOT NULL, hash TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, hash)) WITHOUT ROWID;
-- 日ごとの数だけ（名前もカードの番号も入れない）：created・deleted・meet・sns・fail（保存の失敗）・limit（上限で断った）と、受付・読み・書きの見積もり req・rr・rw
CREATE TABLE IF NOT EXISTS card_daily (day TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, k)) WITHOUT ROWID;
-- 通報されたカードを運営が見た記録（npm run card:show）
CREATE TABLE IF NOT EXISTS card_views (at TEXT NOT NULL, rid TEXT NOT NULL, what TEXT NOT NULL, reason TEXT NOT NULL);
-- スイッチ（'0' で止まる）：enabled＝全体、create＝新しく作る受付だけ、sns＝SNS用QRだけ。ほかに、いまの枚数 n と知らせずみの印
CREATE TABLE IF NOT EXISTS card_flags (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;
INSERT OR IGNORE INTO card_flags (k, v) VALUES ('enabled', '1'), ('create', '1'), ('sns', '1'), ('n', '0');
