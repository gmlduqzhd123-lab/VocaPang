import { CATALOG } from '../data/presets.js';

export const BOSS_GOAL = 6;
export const gradeSets = grade => CATALOG.filter(p => p.grade === grade);
export const bossGroup = id => /^boss-([3-6])-([1-4])$/.exec(id);

export function searchSets(sets, query) {
    const term = query.trim().toUpperCase().replaceAll(' ', '');
    if (!term) return sets;
    return sets.filter(p => [p.label, p.title, p.category, ...p.words.flatMap(w => [w.en, w.ko])]
        .some(text => text?.toUpperCase().replaceAll(' ', '').includes(term)));
}

// 철자별 도감 기록을 그대로 사용해서 예전에 모은 스티커도 반영한다.
export function rating(pack, counts) {
    const count = pack.words.filter(w => counts[w.en] > 0).length;
    return { count, stars: Math.floor(3 * count / pack.words.length) };
}

function shuffle(list, random) {
    const items = [...list];
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

// 세트마다 한 단어씩 돌아가며 뽑는다. 같은 철자는 앞에서 뽑은 뜻만 쓴다.
export function mixSets(sets, random, counts) {
    const queues = sets.map(p => shuffle(p.words, random));
    // 보스전은 각 단원에서 직접 맞힌 횟수가 적은 철자부터 뽑는다. 동률이면 섞은 순서를 쓴다.
    if (counts) {
        for (const queue of queues) queue.sort((a, b) => (counts[b.en] ?? 0) - (counts[a.en] ?? 0));
    }
    const selected = new Map();
    while (selected.size < 12 && queues.some(q => q.length)) {
        for (const queue of queues) {
            while (queue.length) {
                const word = queue.pop();
                if (selected.has(word.en)) continue;
                selected.set(word.en, word);
                break;
            }
            if (selected.size === 12) break;
        }
    }
    return { id: 'mix', title: sets.length + '세트 섞기', words: [...selected.values()] };
}

export function gradeReview(grade, counts, weak, random) {
    const sets = gradeSets(grade);
    const id = (weak ? 'weak-' : 'random-') + grade;
    const title = grade + '학년 ' + (weak ? '약한 단어' : '총정리');
    if (!weak) return { ...mixSets(sets, random), id, title };
    const pool = new Map(sets.flatMap(s => s.words).map(w => [w.en, w]));
    const words = shuffle(pool.values(), random)
        .sort((a, b) => (counts[a.en] ?? 0) - (counts[b.en] ?? 0)).slice(0, 12);
    return { id, title, words };
}

export function bossSets(grade, group) {
    return gradeSets(grade).slice((group - 1) * 3, group * 3);
}

export function bossPack(grade, group, random, counts) {
    return {
        ...mixSets(bossSets(grade, group), random, counts),
        id: 'boss-' + grade + '-' + group, title: grade + '학년 보스 ' + group,
    };
}

export function bossReady(grade, group, counts) {
    return bossSets(grade, group).every(p => rating(p, counts).stars === 3);
}

export function bossHit(hits, directWords) {
    return Math.min(BOSS_GOAL, hits + Number(directWords.length > 0));
}
