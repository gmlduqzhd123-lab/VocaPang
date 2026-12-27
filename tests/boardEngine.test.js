import test from 'node:test';
import assert from 'node:assert/strict';
import {
    initBoard, trySeedWordPattern, findWordMatches, findOneSwapHints,
    swapTiles, isStuck, collectBlast, applyGravityAndRefill,
} from '../src/core/boardEngine.js';
import { WORD_PRESETS } from '../src/data/presets.js';

const dictionary = (...words) => words.map(en => ({ en }));
function board(...rows) {
    return Array.from({ length: 6 }, (_, i) => [...(rows[i] ?? '').padEnd(6, 'X')].map(letter =>
        letter === '.' ? null : { letter, special: null, isNew: false }));
}
function randomStream(seed) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 2 ** 32;
    };
}

test('오른쪽과 아래쪽만 읽으며 빈칸과 역방향은 건너뛴다', () => {
    const grid = board('CAT', 'AXD', 'TXO', 'XXG', 'TAC', 'C.T');
    const matches = findWordMatches(grid, dictionary('CAT', 'DOG'));
    assert.deepEqual(matches.map(m => [m.wordObj.en, m.dir, m.cells[0]]), [
        ['CAT', 'H', { r: 0, c: 0 }], ['CAT', 'V', { r: 0, c: 0 }], ['DOG', 'V', { r: 1, c: 2 }],
    ]);
});

test('교차 단어의 공통 타일과 시간 보상은 한 번만 처리한다', () => {
    const grid = board('XBX', 'CAT', 'XTX');
    grid[1][1].special = 'time';
    const matches = findWordMatches(grid, dictionary('CAT', 'BAT'));
    assert.equal(matches.length, 2);
    const blast = collectBlast(grid, matches);
    assert.equal(blast.cells.length, 5);
    assert.equal(blast.timeBonus, 4);
});

test('겹친 글자도 빠짐없이 읽고 가장 긴 단어부터 반환한다', () => {
    const matches = findWordMatches(board('BANANA'), dictionary('ANA', 'BANANA'));
    assert.deepEqual(matches.map(m => [m.wordObj.en, m.cells[0].c]), [['BANANA', 0], ['ANA', 1], ['ANA', 3]]);
});

test('한 번의 교환으로 완성되는 목표 단어를 우선하고 원본을 보존한다', () => {
    const grid = board('CTA', 'DGO');
    const saved = structuredClone(grid);
    const words = dictionary('CAT', 'DOG');
    const [hint] = findOneSwapHints(grid, words, [words[1]]);
    assert.equal(hint.word, 'DOG');
    const moved = swapTiles(grid, hint.r1, hint.c1, hint.r2, hint.c2);
    assert.equal(findWordMatches(moved, words)[0].wordObj.en, 'DOG');
    assert.deepEqual(grid, saved);
    assert.throws(() => swapTiles(grid, 1, 0, 2, 1), RangeError);
    assert.throws(() => swapTiles(grid, 0, 0, -1, 0), RangeError);
});

test('막힘 판별은 기존 완성 단어나 동일 타일 교환을 힌트로 오인하지 않는다', () => {
    const words = dictionary('CAT');
    assert.ok(isStuck(board(), words));
    assert.ok(isStuck(board('CAT', 'XXX', 'XXZ'), words));
    assert.equal(isStuck(board('CXT', 'XA'), words), false);
});

test('십자형과 순서 교정형 시딩은 원스왑을 만들고 이미 찬 칸을 덮어쓰지 않는다', () => {
    const grid = board(...Array(6).fill('......'));
    for (const value of [0.1, 0.8]) {
        const seeded = trySeedWordPattern(grid, 'FRIEND', [...'FRIEND'], () => value);
        assert.equal(seeded.flat().filter(Boolean).length, value === 0.1 ? 6 : 7);
        assert.ok(findOneSwapHints(seeded, dictionary('FRIEND')).length > 0);
        assert.ok(grid.flat().every(t => !t));
    }
    assert.equal(trySeedWordPattern(board(), 'CAT', [...'CAT'], () => 0), null);
});

test('모든 프리셋의 시작 보드와 섞기에는 프리매치 없이 유효한 수가 있다', () => {
    for (const { words } of WORD_PRESETS) {
        for (let seed = 1; seed <= 12; seed++) {
            const timeLimit = seed % 2 ? 90 : 0;
            const options = { words, targets: words.slice(0, 3), timeLimit, isShuffle: !timeLimit };
            const grid = initBoard(options, randomStream(seed));
            assert.equal(grid.flat().length, Math.max(6, ...words.map(w => w.en.length)) ** 2);
            assert.equal(grid.flat().filter(t => t.special === 'time').length, timeLimit ? 1 : 0);
            assert.deepEqual(findWordMatches(grid, words), []);
            const hints = findOneSwapHints(grid, words);
            assert.ok(hints.length);
            for (const { r1, c1, r2, c2, word } of hints) {
                const swapped = swapTiles(grid, r1, c1, r2, c2);
                assert.ok(findWordMatches(swapped, words).some(m => m.wordObj.en === word));
            }
        }
    }
});

test('반복 글자뿐인 단어장과 고정 난수에서도 보드를 복구한다', () => {
    const words = dictionary('AAA', 'AAAA', 'AAAAA');
    const grid = initBoard({ words }, () => 0);
    assert.equal(findWordMatches(grid, words).length, 0);
    assert.ok(!isStuck(grid, words));
});

test('가장자리 폭탄과 번개는 범위 안에서 한 번씩 터진다', () => {
    const grid = board('CAT');
    grid[0][0].special = 'bomb';
    grid[0][1].special = 'time';
    grid[0][2].special = 'bolt';
    const blast = collectBlast(grid, findWordMatches(grid, dictionary('CAT')));
    assert.equal(blast.hasSpecial, true);
    assert.equal(blast.timeBonus, 4);
    assert.equal(blast.cells.length, 4 + 6);
    const vertical = board('C', 'A', 'T');
    vertical[1][0].special = 'bolt';
    const rowBlast = collectBlast(vertical, findWordMatches(vertical, dictionary('CAT')));
    assert.equal(rowBlast.cells.filter(cell => cell.r === 1).length, 6);
});

test('폭발 후 중력으로 두 번째 단어가 연쇄 완성되며 원본은 바뀌지 않는다', () => {
    // 왼쪽 CAT이 사라지면 그 위의 D만 떨어져 바닥에 DOG가 완성된다.
    const start = board('XXX', 'XXX', 'DXX', 'CXX', 'AXX', 'TOG');
    const before = structuredClone(start);
    const pack = dictionary('CAT', 'DOG');
    const first = findWordMatches(start, pack);
    assert.deepEqual(first.map(m => m.wordObj.en), ['CAT']);
    const after = applyGravityAndRefill(start, {
        words: pack, targets: [], timeLimit: 0, cells: collectBlast(start, first).cells,
    }, () => 0);
    assert.deepEqual(findWordMatches(after, pack).map(m => m.wordObj.en), ['DOG']);
    assert.deepEqual(start, before);
    assert.ok(after.flat().every(t => t && !t.special));
});

test('중력은 움직인 타일과 새 보상만 낙하시키며 특수 속성과 기존 순서를 보존한다', () => {
    const grid = board('A', 'B', 'C', 'D', 'E', 'F');
    grid[2][0].special = 'time';
    grid[5][0].isNew = true;
    const next = applyGravityAndRefill(grid, {
        words: dictionary('CAT'), targets: [], timeLimit: 0,
        cells: [{ r: 3, c: 0 }, { r: 4, c: 0 }],
        spawnSpecial: { pos: { r: 4, c: 0 }, type: 'bomb' },
    }, () => 0);
    assert.equal(next.map(row => row[0].letter).join(''), 'CABCCF');
    assert.equal(next[3][0].special, 'time');
    assert.equal(next[4][0].special, 'bomb');
    assert.deepEqual(next.map(row => row[0].isNew), [true, true, true, true, true, false]);
    assert.ok(grid[5][0].isNew);
});
