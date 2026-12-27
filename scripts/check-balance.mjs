import { WORD_PRESETS } from '../src/data/presets.js';
import { state } from '../src/state.js';
import { initBoard, findOneSwapHints, swapTiles, findWordMatches } from '../src/core/boardEngine.js';
import { swapPower } from '../src/core/specials.js';
import { activeTargets, drawTargets } from '../src/core/mission.js';
import { resolveRound } from '../src/core/round.js';

// 고정 난수로 프리셋마다 250판. 첫 힌트를 최대 세 번 사용한다. 자동 섞기 전 기준.
let seed = 42653;
const rng = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const runs = 250;
const stats = [];
for (const currentPack of WORD_PRESETS) {
    const { words, id } = currentPack;
    const record = { id, chain: 0, stuck: 0, used: 0, earned: 0 };
    for (let i = 0; i < runs; i++) {
        const targets = drawTargets(words, rng);
        const game = { ...state, currentPack, targets, doneTargets: [], missions: 0, magnets: 0,
            grid: initBoard({ words, targets, timeLimit: 90 }, rng) };
        const hints = () => findOneSwapHints(game.grid, words, activeTargets(game));
        let [hint] = hints();
        let used = false, earned = false;
        for (let n = 0; n < 3; n++) {
            const { r1, c1, r2, c2 } = hint;
            game.grid = swapTiles(game.grid, r1, c1, r2, c2);
            let power = swapPower(game.grid, { r: r1, c: c1 }, { r: r2, c: c2 });
            let matches = findWordMatches(game.grid, words);
            let chain = 0;
            while (matches.length || power) {
                if (++chain > 20) throw new Error('연쇄 한도 초과');
                const round = resolveRound(game, matches, chain, power, rng);
                used ||= round.blast.hasSpecial;
                earned ||= Boolean(round.spawnSpecial);
                Object.assign(game, round.updates, { grid: round.grid });
                if (round.newTargets) Object.assign(game, { targets: round.newTargets, doneTargets: [] });
                if (round.startFever) game.isFever = true;
                power = null;
                matches = findWordMatches(game.grid, words);
            }
            if (n === 0 && chain >= 2) record.chain++;
            [hint] = hints();
            if (!hint) { record.stuck++; break; }
        }
        if (earned) record.earned++;
        if (used) record.used++;
    }
    stats.push(record);
    console.log(record);
}
const count = runs * stats.length;
const rate = key => 100 * stats.reduce((sum, row) => sum + row[key], 0) / count;
console.log(count, '판', '첫 연쇄', rate('chain').toFixed(1), '%, 즉시 완성 수 소진', rate('stuck').toFixed(1),
    '%, 특수 블록 사용', rate('used').toFixed(1), '%');
if (rate('chain') < 20 || rate('chain') > 30 || rate('stuck') >= 15 || rate('used') < 25 || rate('used') > 40) {
    process.exitCode = 1;
}
