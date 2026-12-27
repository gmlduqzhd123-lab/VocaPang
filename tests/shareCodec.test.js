import test from 'node:test';
import assert from 'node:assert/strict';
import {
    encodeLesson, decodeLesson, lessonURL, validatePack, parsePack, loadStorage, saveBestScore, savePackToStorage,
} from '../src/data/shareCodec.js';
import { WORD_PRESETS } from '../src/data/presets.js';
import { generateQrSvg } from '../src/ui/qrGenerator.js';

const pack = parsePack('6학년의 꿈 & 가족 #1 🌈', 'cat,고양이,🐱\nDOG,강아지,🐕‍🦺\nHOME,우리 집,👨‍👩‍👦‍👦');
const settings = { mode: 'quiz', allowFreeMove: false, timeLimit: 0 };

test('한글과 복합 이모지를 포함한 수업은 저장소 하위 주소에서 손실 없이 복원된다', () => {
    const url = new URL(lessonURL('https://school.example/VocaPang/index.html?x=1#old', pack, settings));
    assert.equal(url.pathname, '/VocaPang/');
    assert.equal(url.search, '');
    assert.match(url.hash, /^#lesson=[A-Za-z0-9_-]+$/);
    assert.deepEqual(decodeLesson(url.hash.slice(8)), { currentPack: pack, ...settings });
});

test('모든 프리셋과 시간, 모드, 교환 규칙을 지원하고 점수는 공유하지 않는다', () => {
    for (const currentPack of WORD_PRESETS) {
        for (const mode of ['easy', 'quiz', 'listen']) {
            for (const timeLimit of [0, 60, 90, 120]) {
                const options = { mode, timeLimit, allowFreeMove: timeLimit !== 90 };
                const payload = encodeLesson(currentPack, { ...options, bestScore: 999 });
                assert.deepEqual(decodeLesson(payload), { currentPack, ...options });
            }
        }
    }
});

test('깨진 링크, 지원하지 않는 버전과 잘못된 설정은 거부한다', () => {
    for (const payload of ['', '%20', 'x'.repeat(33000), 'bm90anNvbg', btoa('[2,1,2,[],{}]')]) {
        assert.throws(() => decodeLesson(payload));
    }
    for (const invalid of [{ mode: 'other' }, { timeLimit: -1 }, { allowFreeMove: 'false' }]) {
        assert.throws(() => encodeLesson(pack, { ...settings, ...invalid }));
    }
    assert.throws(() => decodeLesson(btoa('[1,"id","title",[["A","a","*"],["DOG","d","!"],["CAT","c","!"]],{"mode":"easy","timeLimit":0,"allowFreeMove":false}]')));
    assert.throws(() => validatePack({ ...pack, words: [pack.words[0], ...pack.words] }));
});

test('입력은 대문자로 정리하고 중복, 빈 줄, 생략한 뜻과 이모지를 처리한다', () => {
    const mixed = parsePack('', ' cat : 고양이 : 🐈\nDog\t강아지\nCAT\n\nsun');
    assert.deepEqual(mixed.words, [
        { en: 'CAT', ko: '고양이', emoji: '🐈' },
        { en: 'DOG', ko: '강아지', emoji: '🌟' },
        { en: 'SUN', ko: 'SUN', emoji: '🌟' },
    ]);
    assert.equal(parsePack('', '[보카팡 단어장] 원본\nABC\nCAT\nDOG').title, '원본');
    assert.throws(() => parsePack('제목', 'ABC\nDEF'));
    assert.throws(() => parsePack('제목', 'DOG\nCAT\nELEVENCHARS'));
});

test('기존 v2 단어장과 최고 점수 키를 읽고 저장한다', () => {
    const entries = new Map();
    const storage = { getItem: key => entries.get(key), setItem: (key, value) => entries.set(key, value) };
    assert.ok(savePackToStorage(pack, storage));
    assert.ok(saveBestScore(420, storage));
    assert.equal(entries.get('vocapang_best_score_v2'), '420');
    assert.equal(entries.get('vocapang_custom_pack_v2'), JSON.stringify(pack));
    assert.deepEqual(loadStorage(storage), { currentPack: pack, bestScore: 420 });
    entries.set('vocapang_custom_pack_v2', '{');
    assert.deepEqual(loadStorage(storage), { bestScore: 420 });
});

test('저장이 차단되어도 메모리에서 진행할 수 있다', () => {
    const fail = () => { throw new Error('storage blocked'); };
    const storage = { getItem: fail, setItem: fail };
    assert.deepEqual(loadStorage(storage), {});
    assert.equal(savePackToStorage(pack, storage), false);
    assert.equal(saveBestScore(5, storage), false);
});

test('QR 한도를 넘긴 링크는 복사로 공유할 수 있다', () => {
    const words = Array.from({ length: 80 }, (_, i) => ({
        en: 'A' + String.fromCharCode(65 + Math.floor(i / 26), 65 + i % 26), ko: '수업 단어', emoji: '🌟',
    }));
    const url = lessonURL('https://school.example/VocaPang/', { ...pack, words }, settings);
    assert.throws(() => generateQrSvg(url), RangeError);
    assert.deepEqual(decodeLesson(new URL(url).hash.slice(8)).currentPack.words, words);
});
