// 問題の文（25問ずつ）。/quiz/q/0.json などになる。画面（main.js）が、使う分だけを読む
import { quizData } from './data.js';
export const getStaticPaths = () => Object.entries(quizData().parts).map(([n, list]) => ({ params: { n }, props: { list } }));
export const GET = ({ props }) => new Response(JSON.stringify(props.list), { headers: { 'Content-Type': 'application/json' } });
