// 遊び方・安心ガイドの顔の画像。髪にブーゲンビリアの花をつけた、テゲスタ！だけのオリジナルの絵（本人が用意）。public/ に置くと本番にも出てしまうので、ここから読みこむ
// 絵を入れかえるときは、同じ名前で faces/ に置き、guideart.js の FACE_SIZE（画像の大きさ）も直す
import { useFaces } from './guideart.js';
import aSoft from './faces/a-soft.webp?url&no-inline';
import aSmile from './faces/a-smile.webp?url&no-inline';
import aWow from './faces/a-wow.webp?url&no-inline';
import bSoft from './faces/b-soft.webp?url&no-inline';
import bSmile from './faces/b-smile.webp?url&no-inline';
import cSmile from './faces/c-smile.webp?url&no-inline';
useFaces({ aSoft, aSmile, aWow, bSoft, bSmile, cSmile });
