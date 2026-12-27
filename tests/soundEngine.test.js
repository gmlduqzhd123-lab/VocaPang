import test from 'node:test';
import assert from 'node:assert/strict';
import { SoundEngine } from '../src/audio/soundEngine.js';

function speechContext(t) {
    const spoken = [];
    const voices = [];
    globalThis.window = {
        speechSynthesis: {
            cancel() {},
            getVoices: () => voices,
            speak: utterance => spoken.push(utterance),
        },
        SpeechSynthesisUtterance: class {
            constructor(text) { this.text = text; }
        },
    };
    const sound = new SoundEngine();
    t.after(() => {
        sound.stopSpeech();
        delete globalThis.window;
    });
    return { spoken, voices, sound };
}

test('음성 목록이 늦게 도착하면 다음 재생에 기기의 영어 음성을 선택한다', t => {
    const { spoken, voices, sound } = speechContext(t);
    sound.speakWord('CAT');
    assert.equal(spoken[0].lang, 'en-US');
    assert.equal(spoken[0].text, 'cat');
    assert.equal(spoken[0].rate, 0.92);
    voices.push({ lang: 'ko-KR' }, { lang: 'en-GB' }, { lang: 'en-US', localService: true });
    assert.equal(sound.cycleMode(), 'slow');
    sound.speakWord('DOG');
    assert.equal(spoken[1].voice, voices[2]);
    assert.equal(spoken[1].rate, 0.65);
    assert.equal(sound.cycleMode(), 'mute');
    sound.speakWord('SUN');
    assert.equal(spoken.length, 2);
});

test('취소된 발음과 중복 종료 이벤트가 연속 듣기를 건너뛰지 않는다', t => {
    const { spoken, sound } = speechContext(t);
    let completed = 0;
    sound.speakWord('CAT', () => completed++);
    sound.speakWord('DOG', () => completed++);
    spoken[0].onerror();
    assert.equal(completed, 0);
    spoken[1].onend();
    spoken[1].onerror();
    assert.equal(completed, 1);
});

test('음성 합성 기능이 없어도 다음 단어로 진행한다', async t => {
    const { sound } = speechContext(t);
    delete window.speechSynthesis;
    await new Promise(resolve => sound.speakWord('SUN', resolve));
});

test('영어 발음 중 효과음을 낮추고 종료와 음소거에 맞게 복원한다', t => {
    const { spoken, sound } = speechContext(t);
    const levels = [];
    sound.ctx = { currentTime: 1 };
    sound.effects = { gain: { setTargetAtTime: gain => levels.push(gain) } };
    sound.speakWord('CAT');
    assert.equal(levels.at(-1), .22);
    spoken[0].onend();
    assert.equal(levels.at(-1), .88);
    sound.cycleMode();
    sound.cycleMode();
    assert.equal(levels.at(-1), 0);
    assert.doesNotThrow(() => sound.playEvent('blast'));
});
