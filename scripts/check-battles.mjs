import assert from 'node:assert/strict';
import { WORD_PRESETS } from '../src/data/presets.js';
import { RIVALS, chooseMove, startPair, exchange, elapse, moveDelay, challenge, solve } from '../src/core/battleEngine.js';
import { usePower, choosePower } from '../src/core/battleItems.js';

let seed = 5062026;
const rng = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
let rounds = 0;
for (const pack of WORD_PRESETS) {
    for (const w of pack.words) {
        const q = challenge(w, rng, pack.words);
        assert.ok(q.hints.length && solve(q, q.hints[0]), w.en);
        rounds++;
    }
}
console.log('한 수 문제', rounds, '개 확인');
// 같은 출발판에서 각 난이도가 90초 동안 실제 교환을 수행한다.
const stats = RIVALS.map(() => ({ moves: 0, score: 0, casts: 0 }));
for (const pack of WORD_PRESETS) {
    const [initial, enemy] = startPair(pack, rng);
    for (const [level, stat] of stats.entries()) {
        let p = initial, other = enemy, ms = 90000;
        while (ms > 0) {
            const wait = moveDelay(level, rng, p.grid.length);
            ms -= wait;
            if (ms < 0) break;
            p = elapse(p, wait);
            other = elapse(other, wait);
            const move = chooseMove(p, level, rng);
            assert.ok(move, pack.id);
            const step = exchange(p, move, rng);
            assert.ok(step && step.player.score > p.score, pack.id);
            p = step.player;
            stat.moves++;
            const item = choosePower(p, other, 'normal', rng);
            const cast = item && usePower(p, other, item, 'normal', rng);
            if (cast) {
                p = cast.player;
                other = cast.opponent;
                stat.casts++;
            }
        }
        assert.ok(p.direct.length);
        stat.score += p.score;
    }
}
for (const [i, stat] of stats.entries()) {
    console.log(RIVALS[i].name, '평균 교환', (stat.moves / WORD_PRESETS.length).toFixed(1),
        '평균 점수', Math.round(stat.score / WORD_PRESETS.length), '아이템 사용', stat.casts);
    if (i) assert.ok(stat.score > stats[i - 1].score && stat.moves > stats[i - 1].moves);
}
