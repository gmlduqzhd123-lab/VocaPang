import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, GRADES, WORD_PRESETS, presetById, setInfo } from '../src/data/presets.js';
import { lessonURL, decodeLesson, parsePack, validatePack } from '../src/data/shareCodec.js';
import { loadLibrary, rememberPack, saveLibrary } from '../src/data/libraryStore.js';
import { loadProgress, recordProgress, saveProgress } from '../src/data/progress.js';
import { generateQrSvg } from '../src/ui/qrGenerator.js';
import {
    gradeSets, gradeReview, mixSets, rating, searchSets, bossSets, bossPack, bossGroup, bossReady, bossHit, BOSS_GOAL,
} from '../src/core/library.js';
import {
    boardSize, initBoard, collectBlast, applyGravityAndRefill, findOneSwapHints, swapTiles, findWordMatches,
} from '../src/core/boardEngine.js';
import { remixBoard, magnetBoard } from '../src/core/refill.js';

const random = (seed = 831) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
const spellings = pack => pack.words.map(w => w.en);
const entries = sets => sets.flatMap(spellings);
const counts = words => Object.fromEntries(words.map(word => [word, 1]));
const store = () => {
    const data = new Map();
    return { setItem: (key, value) => data.set(key, value), getItem: key => data.get(key) ?? null };
};

test('기본 48세트와 특별 12세트 모두 뜻과 그림이 있는 12단어로 구성한다', () => {
    assert.deepEqual(GRADES, [3, 4, 5, 6]);
    assert.equal(CATALOG.length, 60);
    assert.equal(WORD_PRESETS.length, 60);
    for (const grade of GRADES) {
        const sets = gradeSets(grade);
        assert.deepEqual(sets.map(p => p.unit), Array.from({ length: 12 }, (_, i) => i + 1));
        assert.equal(Math.max(...entries(sets).map(en => en.length)), 6);
    }
    for (const category of ['소리와 철자', '계절 행사', '긴 단어']) {
        assert.equal(CATALOG.filter(p => p.grade === null && p.category === category).length, 4);
    }
    for (const key of ['id', 'title', 'mission']) assert.equal(new Set(CATALOG.map(p => p[key])).size, 60);
    for (const pack of CATALOG) {
        assert.deepEqual(validatePack(pack), presetById(pack.id));
        const codes = spellings(pack);
        assert.equal(codes.length, 12);
        assert.equal(new Set(codes).size, codes.length);
        for (const { en, ko, emoji } of pack.words) {
            assert.match(en, pack.category === '긴 단어' ? /^[A-Z]{7,10}$/ : /^[A-Z]{3,6}$/);
            assert.match(ko, /[가-힣]/u, en);
            assert.ok(emoji.trim().length > 0);
            assert.ok(!codes.some(other => other !== en && other.includes(en)), pack.id + ' ' + en);
        }
    }
    assert.equal(entries(CATALOG).length, 720);
    assert.equal(new Set(entries(CATALOG)).size, 538);
});

test('이전 단원 ID와 제목, 영문·한글·주제 검색이 유지된다', () => {
    for (const id of ['g3_animals', 'g3_fruits', 'g4_school', 'g4_colors', 'g5_actions', 'g6_world']) {
        const pack = presetById(id);
        assert.equal(setInfo({ ...pack, id: 'custom' }).id, id);
    }
    assert.equal(setInfo({ title: CATALOG[0].title, words: [] }), undefined);
    assert.ok(searchSets(CATALOG, '  고 양이 ').some(p => p.id === 'g3_animals'));
    assert.deepEqual(searchSets(CATALOG, 'elePHant').map(p => p.id), ['special_longzoo']);
    assert.equal(searchSets(CATALOG, '계절행사').length, 4);
    assert.equal(searchSets(CATALOG, '없는제목').length, 0);
});

test('수집한 철자 수로 세트 별을 주고, 세 단원 단위로 보스전을 추천한다', () => {
    const sets = bossSets(3, 1);
    const pack = sets[0];
    for (const n of [0, 3, 4, 7, 8, 11, 12]) {
        const collected = counts(spellings(pack).slice(0, n));
        if (n) collected.CAT = 40;
        assert.deepEqual(rating(pack, collected), { count: n, stars: Math.floor(n / 4) });
    }
    const words = entries(sets);
    assert.equal(bossReady(3, 1, counts(words.slice(0, -1))), false);
    assert.equal(bossReady(3, 1, counts(words)), true);
    assert.equal(bossReady(3, 2, counts(words)), false);
    assert.equal(bossHit(1, []), 1);
    assert.equal(bossHit(1, ['CAT', 'DOG']), 2);
    assert.equal(bossHit(BOSS_GOAL, ['CAT']), BOSS_GOAL);
    assert.equal(bossGroup('boss-2-5'), null);
    const often = counts(sets.flatMap(p => spellings(p).slice(4)));
    const targeted = bossPack(3, 1, random(), often);
    assert.ok(spellings(targeted).every(word => !often[word]));
});

test('학년 총정리와 혼합은 중복을 건너뛰며 균등하게 뽑고 약한 단어는 직접 완성 횟수를 따른다', () => {
    const rng = random();
    const two = [presetById('g3_animals'), presetById('g4_school')];
    const mixed = mixSets(two, rng);
    assert.equal(mixed.words.length, 12);
    for (const pack of two) assert.equal(mixed.words.filter(w => pack.words.includes(w)).length, 6);
    for (const grade of GRADES) {
        const sets = gradeSets(grade);
        const pool = [...new Set(entries(sets))];
        const seen = Object.fromEntries(pool.map((en, i) => [en, i]));
        const weak = gradeReview(grade, seen, true, rng);
        assert.deepEqual(spellings(weak), pool.slice(0, 12));
        for (let i = 0; i < 40; i++) {
            const review = gradeReview(grade, {}, false, rng);
            assert.equal(new Set(spellings(review)).size, 12);
            for (const p of sets) assert.ok(review.words.some(w => p.words.includes(w)));
        }
    }
    assert.deepEqual(mixSets(two, random()), mixed);
});

test('60세트와 보스전 16개의 QR에 같은 단어만 담기며 수집 기록은 공유하지 않는다', () => {
    const rng = random();
    const settings = { mode: 'quiz', timeLimit: 90, allowFreeMove: false };
    const bosses = [];
    for (const grade of GRADES) {
        for (const group of [1, 2, 3, 4]) {
            const boss = bossPack(grade, group, rng);
            assert.equal(boss.id, 'boss-' + grade + '-' + group);
            for (const p of bossSets(grade, group)) assert.equal(boss.words.filter(w => p.words.includes(w)).length, 4);
            bosses.push(boss);
        }
    }
    for (const pack of [...WORD_PRESETS, ...bosses]) {
        const url = new URL(lessonURL('https://gmlduqzhd123-lab.github.io/VocaPang/', pack,
            { ...settings, library: { favorites: ['g4_school'] }, progress: { words: { CAT: 9 } } }));
        assert.deepEqual(decodeLesson(url.hash.slice(8)), { currentPack: pack, ...settings });
        assert.match(generateQrSvg(url.href), /^<svg/);
    }
});

test('최근 세트 세 개, 즐겨찾기, 내 단어장, 왕관과 도장은 손상된 항목을 제외하고 복원한다', () => {
    const storage = store();
    const shelf = loadLibrary(storage);
    for (const i of [0, 1, 2, 3, 1]) rememberPack(shelf, WORD_PRESETS[i]);
    assert.deepEqual(shelf.recent, [1, 3, 2].map(i => WORD_PRESETS[i].id));
    rememberPack(shelf, parsePack('학교', 'ABC\nDEF\nGHI'));
    const latest = parsePack('학교', 'teacher,선생님\nreading\nhelicopter');
    rememberPack(shelf, latest);
    assert.deepEqual(shelf.mine, [latest]);
    shelf.mine.push(null, { title: '깨짐' }, WORD_PRESETS[0]);
    shelf.favorites = ['g3_animals', 'g3_animals', 'deleted'];
    shelf.crowns = ['boss-3-1', 'boss-8-4'];
    shelf.stamps = ['special_summer', 'special_longworld'];
    assert.ok(saveLibrary(shelf, storage));
    assert.deepEqual(loadLibrary(storage), { mine: [latest], recent: shelf.recent, favorites: ['g3_animals'],
        crowns: ['boss-3-1'], stamps: ['special_summer'] });
    assert.equal(saveLibrary(shelf, { setItem() { throw new Error(); } }), false);
    assert.deepEqual(loadLibrary({ getItem() { throw new Error(); } }), loadLibrary(store()));
});

test('7~10칸은 맨 끝 열의 특수 효과, 전체 폭발, 낙하, 자석, 섞기와 도감 기록을 지원한다', () => {
    const rng = random();
    const packs = CATALOG.filter(p => p.category === '긴 단어');
    assert.deepEqual(packs.map(p => boardSize(p.words)), [7, 8, 9, 10]);
    for (const pack of packs) {
        const { words } = pack;
        const size = boardSize(words);
        const targets = words.filter(w => w.en.length === size);
        const options = { words, targets, timeLimit: 0 };
        const grid = initBoard(options, rng);
        const last = size - 1;
        const pos = { r: last, c: last };
        grid[last][last].special = 'rocket';
        const beam = collectBlast(grid, [{ cells: [pos], dir: 'H' }]);
        assert.equal(beam.cells.length, size);
        assert.ok(beam.cells.every(cell => cell.c === last));
        const falling = applyGravityAndRefill(grid, { ...options, cells: [pos] }, rng);
        assert.equal(falling[last][last].letter, grid[last - 1][last].letter);
        assert.equal(falling[last][last].fall, 1);
        const shuffled = remixBoard(grid, options, rng);
        assert.equal(shuffled[last][last].special, 'rocket');
        const magnet = magnetBoard(grid, words, targets, rng);
        assert.ok(findOneSwapHints(magnet, words, targets).some(h => h.word.length === size));
        grid[last][last].special = grid[last][last - 1].special = 'rainbow';
        const blast = collectBlast(grid, [], { from: pos, to: { r: last, c: last - 1 }, dir: 'H' });
        assert.equal(blast.cells.length, size ** 2);
        const storage = store();
        const progress = recordProgress(loadProgress(storage), [targets[0].en], pack, 1, false).progress;
        assert.ok(progress.badges.includes('six'));
        assert.ok(saveProgress(progress, storage));
        assert.deepEqual(loadProgress(storage), progress);
    }
});

test('교환된 줄만 보는 힌트가 각 교환 후 전체 보드를 다시 읽은 결과와 일치한다', () => {
    const rng = random();
    for (const { words } of CATALOG) {
        const targets = words.slice(-3);
        const grid = initBoard({ words, targets }, rng);
        const expected = [];
        grid.forEach((row, r1) => row.forEach((t, c1) => {
            for (const [r2, c2] of [[r1, c1 + 1], [r1 + 1, c1]]) {
                if (!grid[r2]?.[c2] || grid[r2][c2].letter === t.letter) continue;
                const moved = swapTiles(grid, r1, c1, r2, c2);
                const hits = findWordMatches(moved, words).filter(m => m.cells.some(({ r, c }) =>
                    (r === r1 && c === c1) || (r === r2 && c === c2)));
                if (!hits.length) continue;
                const target = hits.find(m => targets.includes(m.wordObj));
                const word = (target ?? hits[0]).wordObj.en;
                expected.push({ r1, c1, r2, c2, word, priority: word.length + (target ? 10 : 0) });
            }
        }));
        assert.deepEqual(findOneSwapHints(grid, words, targets), expected.sort((a, b) => b.priority - a.priority));
    }
});
