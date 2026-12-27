import test from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../src/state.js';
import { WORD_PRESETS } from '../src/data/presets.js';
import { loadProgress, recordProgress, mastery, saveProgress } from '../src/data/progress.js';
import { findOneSwapHints, findWordMatches, swapTiles } from '../src/core/boardEngine.js';
import { collectBlast, swapPower } from '../src/core/specials.js';
import { comboPraise, specialReward, finalItemBonus, scoreRound } from '../src/core/scoreEngine.js';
import { advanceMission, activeTargets, drawTargets, missionTheme } from '../src/core/mission.js';
import { magnetBoard, remixBoard } from '../src/core/refill.js';
import { resolveRound } from '../src/core/round.js';

const empty = () => Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => ({ letter: 'X', special: null })));
const words = ['CAT', 'DOG', 'FOX'].map(en => ({ en }));
const from = { r: 2, c: 1 }, to = { r: 2, c: 2 };
function pair(a, b) {
    const grid = empty();
    grid[2][1] = { letter: 'A', special: a };
    grid[2][2] = { letter: 'B', special: b };
    return grid;
}
const explode = grid => collectBlast(grid, [], swapPower(grid, from, to));

test('특수 블록 조합의 범위가 겹쳐도 각 칸은 한 번만 처리한다', () => {
    for (const [a, b, count] of [
        ['bomb', 'bomb', 25], ['rocket', 'rocket', 11], ['bomb', 'rocket', 27],
        ['rocket', 'bomb', 27], ['rainbow', 'rainbow', 36],
    ]) {
        const grid = pair(a, b);
        const before = structuredClone(grid);
        const { cells, combo } = explode(grid);
        assert.equal(cells.length, count, a + '+' + b);
        assert.equal(new Set(cells.map(p => p.r * 6 + p.c)).size, count);
        assert.ok(combo);
        assert.deepEqual(grid, before);
    }
    assert.equal(swapPower(pair('bomb', 'time'), from, to), null);
    assert.equal(swapPower(pair('rocket', null), from, to), null);
});

test('무지개는 바꾼 글자를 모두 지우고 폭탄과 만나면 각 글자 주변을 폭발시킨다', () => {
    const grid = pair('rainbow', null);
    grid[4][4].letter = 'B';
    grid[5][5].special = 'time';
    assert.equal(explode(grid).cells.length, 3);
    grid[2][2].special = 'bomb';
    const blast = explode(grid);
    assert.equal(blast.cells.length, 17);
    assert.equal(blast.timeBonus, 4);
    assert.equal(explode(pair('rainbow', 'time')).timeBonus, 4);
});

test('폭탄 연쇄에 두 번 닿은 시계와 다른 특수 블록을 한 번씩만 발동한다', () => {
    const grid = pair('bomb', 'bomb');
    grid[1][1].special = 'time';
    grid[2][3].special = 'cross';
    const blast = collectBlast(grid, [{ cells: [from], dir: 'H' }]);
    assert.equal(blast.timeBonus, 4);
    assert.equal(blast.effects.length, 4);
    assert.ok(blast.cells.some(p => p.r === 5 && p.c === 3));
    assert.equal(finalItemBonus(grid), 150);
});

test('로켓은 단어와 직각으로 발사되고 교차 단어는 슈퍼 번개 한 개를 만든다', () => {
    const grid = empty();
    grid[2][2].special = 'rocket';
    for (const dir of ['H', 'V']) {
        const { cells } = collectBlast(grid, [{ cells: [to], dir }]);
        assert.equal(cells.length, 6);
        assert.ok(cells.every(cell => (dir === 'H' ? cell.c : cell.r) === 2));
    }
    const hit = { wordObj: words[0], cells: [from, to], dir: 'H' };
    assert.deepEqual(specialReward(hit, [hit, { cells: [to], dir: 'V' }]), { type: 'cross', pos: to });
});

test('글자가 맞지 않는 특수 조합은 점수에만 반영하며 학습과 콤보를 늘리지 않는다', () => {
    const grid = pair('bomb', 'rocket');
    const before = { ...state, grid, targets: words, currentPack: { words }, combo: 3, isFever: true };
    const round = resolveRound(before, [], 1, swapPower(grid, from, to), () => .45);
    const after = { ...before, ...round.updates };
    assert.equal(after.score, 270);
    assert.equal(after.combo, 3);
    assert.equal(after.totalClearedCount, 0);
    assert.deepEqual(after.clearedWordsMap, {});
    assert.deepEqual(after.doneTargets, []);
    assert.equal(round.spawnSpecial, null);
});

test('떨어진 거리와 열의 순서를 지키며 새로 채우는 칸에서만 보조 연쇄를 만든다', () => {
    const grid = empty();
    [...'CAT'].forEach((letter, c) => { grid[4][c].letter = letter; });
    grid[3][0] = { letter: 'J', special: 'bomb' };
    const before = structuredClone(grid);
    const game = { ...state, grid, timeLimit: 0, currentPack: { words }, targets: words };
    const round = resolveRound(game, findWordMatches(grid, words), 1, null, () => 0);
    assert.deepEqual(grid, before);
    assert.equal(round.grid[4][0].letter, 'J');
    assert.equal(round.grid[4][0].special, 'bomb');
    assert.equal(round.grid[4][0].fall, 1);
    assert.equal(round.grid[5][0].fall, 0);
    assert.equal(round.grid[0][0].fall, 1);
    assert.equal(findWordMatches(round.grid, words)[0].wordObj.en, 'DOG');
    assert.deepEqual(round.updates.doneTargets, ['CAT']);
});

test('세 목표가 다 모일 때 한 번만 보상하며 다음에는 덜 맞힌 단어부터 뽑는다', () => {
    const partial = { ...state, targets: words, doneTargets: ['CAT'] };
    assert.deepEqual(activeTargets(partial), words.slice(1));
    const again = scoreRound(partial, [{ wordObj: words[0] }], { timeBonus: 0 });
    assert.equal(again.gainedScore, 120);
    assert.deepEqual(again.clearedTargetIndices, []);
    const prize = advanceMission(partial, [1, 2]);
    assert.equal(prize.magnets, 1);
    assert.equal(prize.missions, 1);
    assert.deepEqual(advanceMission({ ...partial, ...prize }, [0]), prize);
    const choices = drawTargets([...words, { en: 'PIG' }], () => 0, { DOG: { count: 2 } });
    assert.ok(!choices.some(w => w.en === 'DOG'));
});

test('자석으로 같은 글자의 목표도 한 수에 맞힐 수 있고 섞기 뒤에 특수 블록이 남는다', () => {
    const grid = pair('time', 'rocket');
    const before = structuredClone(grid);
    for (const target of [{ en: 'AAAAAA' }, { en: 'DOG' }]) {
        const list = [...words, target].filter((w, i, a) => a.findIndex(v => w.en === v.en) === i);
        const next = magnetBoard(grid, list, [target], () => 0);
        assert.equal(findWordMatches(next, list).length, 0);
        const [hint] = findOneSwapHints(next, list, [target]);
        assert.equal(hint.word, target.en);
        const moved = swapTiles(next, hint.r1, hint.c1, hint.r2, hint.c2);
        assert.ok(findWordMatches(moved, list).some(m => m.wordObj.en === target.en));
    }
    const remixed = remixBoard(grid, { words, targets: words }, () => 0);
    assert.equal(remixed[2][1].special, 'time');
    assert.equal(remixed[2][2].special, 'rocket');
    assert.deepEqual(grid, before);
});

test('전체 프리셋의 기존 수업 링크와 맞춤 단어장에 해당하는 미션이 열린다', () => {
    const titles = new Set();
    for (const pack of WORD_PRESETS) {
        const theme = missionTheme(pack);
        titles.add(theme[1]);
        assert.deepEqual(missionTheme({ ...pack, id: 'custom' }), theme);
    }
    assert.equal(titles.size, 60);
    assert.equal(missionTheme({ id: 'constructor' })[1], '단어 보물 찾기');
    assert.deepEqual([1, 2, 3, 5, 7, 10].map(comboPraise),
        ['GOOD!', 'GREAT!', 'AMAZING!', 'FANTASTIC!', 'EXCELLENT!', 'SUPER STAR!']);
});

test('도감은 직접 완성한 단어의 1·3·5회 별과 여섯 배지를 중복 없이 보존한다', () => {
    const pack = { words };
    const first = recordProgress(state.progress, ['CAT'], pack, 1, false);
    assert.deepEqual(first.unlocked, ['first']);
    assert.deepEqual(state.progress.words, {});
    const cascade = recordProgress(first.progress, [], pack, 5, true);
    assert.deepEqual(cascade.progress.words, { CAT: 1 });
    assert.deepEqual(cascade.unlocked, ['fever', 'combo']);
    const final = recordProgress(cascade.progress, [...Array(6).fill('CAT'), 'DOG', 'FOX', 'YELLOW'], pack, 7, true);
    assert.deepEqual(final.unlocked, ['ten', 'six', 'pack']);
    assert.equal(final.progress.badges.length, 6);
    assert.deepEqual([0, 1, 2, 3, 4, 5].map(mastery), [0, 1, 1, 2, 2, 3]);
    let payload;
    const store = { getItem: () => payload, setItem(key, value) { payload = value; } };
    assert.ok(saveProgress(final.progress, store));
    assert.deepEqual(loadProgress(store).words, final.progress.words);
    assert.doesNotMatch(payload, /emoji|title|ko/);
});

test('저장소 손상, 차단과 잘못된 배지 값을 견딘다', () => {
    const broken = { getItem: () => '{', setItem() { throw new Error('quota'); } };
    assert.equal(saveProgress(state.progress, broken), false);
    assert.deepEqual(loadProgress(broken), state.progress);
    const data = { words: { CAT: 2, DOG: -1, BAD: '3', abc: 10 }, badges: ['first', 'first', 'other'] };
    assert.deepEqual(loadProgress({ getItem: () => JSON.stringify(data) }), { words: { CAT: 2 }, badges: ['first'] });
});
