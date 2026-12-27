import test from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../src/state.js';
import { scoreRound, resultBadge, specialReward } from '../src/core/scoreEngine.js';

const match = en => ({ wordObj: { en }, cells: Array.from(en, (_, c) => ({ r: 0, c })) });
const plain = { hasSpecial: false, timeBonus: 0 };

test('같은 목표가 교차해도 보너스와 콤보는 폭발 한 번에 한 번만 준다', () => {
    const previous = { ...state, targets: [{ en: 'CAT' }] };
    const round = scoreRound(previous, [match('CAT'), match('CAT')], { hasSpecial: true, timeBonus: 4 });
    assert.equal(round.gainedScore, 2 * 120 + 120 + 100);
    assert.equal(round.updates.combo, 1);
    assert.equal(round.updates.comboRemainMs, 8000);
    assert.equal(round.updates.timeLeft, 94);
    assert.equal(round.updates.clearedWordsMap.CAT.count, 2);
    assert.deepEqual(round.clearedTargetIndices, [0]);
    assert.deepEqual(previous.clearedWordsMap, {});
});

test('연쇄의 콤보와 피버가 정산되며 피버 발동 다음 폭발부터 2배다', () => {
    const hit = [match('FISH')];
    const previous = { ...state, combo: 1, feverGauge: 65 };
    const round = scoreRound(previous, hit, plain, 2);
    assert.equal(round.gainedScore, 120);
    assert.equal(round.startFever, true);
    assert.equal(round.updates.feverGauge, 100);
    const fever = scoreRound({ ...state, isFever: true, feverGauge: 100, combo: 12 }, hit, plain);
    assert.equal(fever.gainedScore, 160 * 3 * 2);
    assert.equal(fever.startFever, false);
    assert.equal(fever.updates.maxCombo, 13);
});

test('연습 모드에 시간 보너스가 붙지 않고 길이에 따라 특수 타일 종류와 기준 칸을 정한다', () => {
    const round = scoreRound({ ...state, timeLeft: 0, timeLimit: 0 }, [match('CAT')], { ...plain, timeBonus: 4 });
    assert.equal(round.updates.timeLeft, 0);
    assert.equal(round.timeBonus, 0);
    assert.equal(round.spawnSpecial, null);
    assert.deepEqual(specialReward(match('FISH')), { type: 'bomb', pos: { r: 0, c: 2 } });
    assert.equal(specialReward(match('APPLE')).type, 'rocket');
    assert.deepEqual(specialReward(match('FRIEND')), { type: 'rainbow', pos: { r: 0, c: 3 } });
});

test('점수 또는 터뜨린 단어 수가 별점 기준을 넘으면 칭호가 바뀐다', () => {
    assert.equal(resultBadge(799, 4).stars, '⭐');
    assert.equal(resultBadge(800, 0).stars, '⭐⭐');
    assert.equal(resultBadge(0, 10).stars, '⭐⭐⭐');
});
