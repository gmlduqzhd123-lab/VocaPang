import test from 'node:test';
import assert from 'node:assert/strict';
import {
    startPair, chooseMove, exchange, moveDelay, elapse, cellIds, blocked, legalHints,
    solve, challenge, questionList, damage, reviewWords, settleQuestion, RIVALS,
} from '../src/core/battleEngine.js';
import { POWERS, offensive, choosePower, usePower, unavailable } from '../src/core/battleItems.js';
import { loadLeague, saveLeague, finishLeague } from '../src/data/battleStore.js';
import { WORD_PRESETS } from '../src/data/presets.js';
import { findWordMatches, swapTiles } from '../src/core/boardEngine.js';
import { parsePack } from '../src/data/shareCodec.js';

const rng = (seed = 55) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
const pack = WORD_PRESETS[0];

test('같은 출발판의 5단계 AI가 실제 교환으로만 득점하며 학생 보드와 기록은 유지된다', () => {
    for (const p of [pack, WORD_PRESETS.at(-1), parsePack('우리 반', 'CAT\nDOG\nHELICOPTER')]) {
        const [student, ai] = startPair(p, rng());
        assert.deepEqual(student, ai);
        assert.notEqual(student.grid[0][0], ai.grid[0][0]);
        const snapshot = structuredClone(ai);
        for (const [level, { range }] of RIVALS.entries()) {
            const move = chooseMove(ai, level, rng());
            const swapped = swapTiles(ai.grid, move.r1, move.c1, move.r2, move.c2);
            const result = exchange(ai, move, rng());
            assert.deepEqual(result.direct, findWordMatches(swapped, p.words).map(m => m.wordObj.en));
            assert.ok(result.direct.length && result.player.score > 0);
            assert.equal(result.player.score, result.rounds.reduce((sum, r) => sum + r.points, 0));
            assert.deepEqual(ai, snapshot);
            assert.deepEqual(student, snapshot);
            assert.equal(moveDelay(level, () => 0), range[0] * 1000);
            assert.equal(moveDelay(level, () => .999999), range[1] * 1000);
            assert.ok(moveDelay(level, rng(), 10) > moveDelay(level, rng(), 6));
        }
    }
});

test('무효 교환에는 득점이 없고, 특수 조합만 발동하면 직접 완성과 에너지가 늘지 않는다', () => {
    const [p] = startPair(pack, rng());
    p.grid = p.grid.map(row => row.map(() => ({ letter: 'X', special: null })));
    const m = { r1: 0, c1: 0, r2: 0, c2: 1 };
    assert.equal(exchange(p, m, rng()), null);
    assert.equal(exchange(p, m, rng(), true).player.score, 0);
    p.grid[0][0].special = p.grid[0][1].special = 'rainbow';
    const result = exchange(p, m, rng());
    assert.equal(result.rounds[0].combo, '무지개 대폭발');
    assert.equal(result.player.energy, 0);
    assert.deepEqual(result.player.direct, []);
    assert.ok(legalHints(result.player).length);
});

test('단어 연쇄와 직접 완성은 분리하며 콤보와 피버가 시계에 맞춰 끝난다', () => {
    const rand = rng(831);
    let [p] = startPair(pack, rand);
    let sawChain = false;
    for (let i = 0; i < 8; i++) {
        const step = exchange(p, chooseMove(p, 2, rand), rand);
        if (step.rounds.length > 1) sawChain = true;
        assert.deepEqual(step.player.direct, [...new Set([...p.direct, ...step.direct])]);
        p = step.player;
    }
    assert.ok(sawChain);
    assert.ok(p.combo >= 8 && p.isFever);
    assert.equal(elapse(p, 8000).combo, 0);
    assert.ok(elapse(p, 8000).isFever);
    assert.equal(elapse(p, 10000).feverGauge, 0);
});

test('공격 5종은 양쪽 에너지·보호 시간을 지키며 다음 수를 막지 않는다', () => {
    const rand = rng();
    for (const pack of [WORD_PRESETS[0], WORD_PRESETS.at(-1)]) {
        const [a, b] = startPair(pack, rand);
        a.energy = 100;
        b.combo = 2;
        b.comboRemainMs = 6000;
        for (const id of Object.keys(POWERS).filter(offensive)) {
            const snapshot = structuredClone([a, b]);
            assert.equal(usePower(a, b, id, 'off', rand), null);
            const { player, opponent } = usePower(a, b, id, 'normal', rand);
            assert.deepEqual([a, b], snapshot);
            assert.equal(player.energy, 0);
            assert.ok(legalHints(opponent).length);
            assert.equal(usePower(a, opponent, 'ice', 'normal', rand), null);
            assert.equal(opponent.score, b.score);
            assert.equal(elapse(opponent, 8000).effect, null);
            if (id === 'bolt') assert.equal(opponent.comboRemainMs, 3000);
            if (id === 'wind') assert.deepEqual(findWordMatches(opponent.grid, pack.words), []);
            if (id === 'ice') {
                assert.equal(opponent.effect.cells.length, 3);
                const n = opponent.grid.length;
                const i = opponent.effect.cells[0];
                const frozen = { r1: Math.floor(i/n), c1: i%n, r2: Math.floor(i/n), c2: i%n ? i%n-1 : 1 };
                assert.ok(blocked(opponent, frozen));
                assert.equal(exchange(opponent, frozen, rand, true), null);
            }
            if (id === 'cloud') assert.equal(opponent.effect.cells.length, 5);
            if (id === 'slow') assert.equal(exchange(opponent, legalHints(opponent)[0], rand).player.energy, 25);
        }
        const mild = usePower(a, b, 'ice', 'mild', rand).opponent;
        assert.equal(mild.effect.ms, 2000);
        assert.equal(mild.immuneMs, 12000);
        assert.ok(cellIds(legalHints(mild)[0], mild.grid.length).every(i => !mild.effect.cells.includes(i)));
    }
});

test('방패, 햇살, 자석, 무지개, 불꽃을 사용하고 공격 끄기를 AI도 지킨다', () => {
    const rand = rng(900);
    const [a, b] = startPair(pack, rand);
    assert.ok(unavailable(a, b, 'fire', 'normal'));
    assert.equal(choosePower(a, b, 'normal', rand), null);
    a.energy = b.energy = 100;
    const shield = usePower(a, b, 'shield', 'normal', rand).player;
    const defended = usePower(b, shield, 'cloud', 'normal', rand);
    assert.ok(defended.defended && !defended.opponent.shield && !defended.opponent.effect);
    const iced = usePower(b, a, 'ice', 'normal', rand).opponent;
    assert.equal(choosePower(iced, b, 'normal', rand), 'sun');
    assert.equal(usePower(iced, b, 'sun', 'normal', rand).player.effect, null);
    const magnet = usePower(a, b, 'magnet', 'normal', rand).player;
    assert.ok(legalHints(magnet).some(m => a.targets.some(w => w.en === m.word)));
    assert.ok(usePower(a, b, 'rainbow', 'normal', rand).player.grid.flat().some(t => t.special === 'rainbow'));
    assert.equal(usePower({ ...a, feverGauge: 55 }, b, 'fire', 'normal', rand).player.feverRemainMs, 10000);
    for (let i = 0; i < 20; i++) assert.ok(!offensive(choosePower(a, b, 'off', rand)));
});

test('한 수 문제와 교대 진행은 긴 단어와 반복 철자에서도 유효하고, 동점은 한 문제로 판정한다', () => {
    const rand = rng(4);
    const words = parsePack('복습', 'AAA\nTIGER\nHELICOPTER').words;
    const q = challenge(pack.words[0], rand, pack.words);
    assert.ok(q.grid.flat().some(cell => !q.word.en.includes(cell.letter)));
    const list = questionList(words, 30, rand);
    assert.equal(list.length, 30);
    for (const [i, w] of list.entries()) {
        assert.notEqual(w, list[i - 1]);
        const q = challenge(w, rand);
        assert.deepEqual(findWordMatches(q.grid, [w]), []);
        assert.ok(solve(q, q.hints[0]));
        assert.equal(damage(w), w.en.length >= 5 ? 2 : 1);
    }
    const m = { problem: { word: words[1] }, questions: list, turn: 29, mode: 'team', points: [12, 14] };
    assert.deepEqual(settleQuestion(m, true), { points: [14, 14], winner: null });
    assert.equal(settleQuestion({ ...m, sudden: true }, false).winner, 1);
    assert.equal(settleQuestion({ ...m, mode: 'speed', points: [2, 2] }, true).winner, 0);
    assert.deepEqual(reviewWords(pack, ['DOG'], ['CAT', 'DOG']), [pack.words[0]]);
});

test('기기 리그 기록은 승리만 보상하며 12경기로 제한하고 손상·차단을 처리한다', () => {
    const data = new Map();
    const store = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) };
    const empty = loadLeague(store);
    let league = empty;
    for (let i = 0; i < 18; i++) {
        league = finishLeague(league, { mode: 'speed', rival: 2, won: !i, mine: i ? 1 : 4, theirs: i ? 4 : 1, date: i, words: 2 });
    }
    assert.equal(league.games, 18);
    assert.equal(league.wins[2], 1);
    assert.equal(league.records.length, 12);
    league.outfit = 2;
    assert.ok(saveLeague(league, store));
    assert.deepEqual(loadLeague(store), league);
    assert.equal(saveLeague(empty, {}), false);
    for (const bad of ['}', 'null', '{"records":[null,{"mode":"x"}],"wins":[-1,"oops"],"outfit":1}']) {
        assert.deepEqual(loadLeague({ getItem: () => bad }), empty);
    }
});
