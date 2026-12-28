import test from 'node:test';
import assert from 'node:assert/strict';
import { bindFullscreen } from '../src/ui/fullscreen.js';

function fixture() {
    const doc = new EventTarget();
    const root = doc.documentElement = { dataset: {} };
    const buttons = Array.from({ length: 5 }, () => Object.assign(new EventTarget(), {
        setAttribute(name, value) { this[name] = value; },
        tap() { this.dispatchEvent(new Event('click')); },
    }));
    doc.querySelectorAll = () => buttons;
    const messages = [];
    const bind = () => bindFullscreen(doc, text => messages.push(text));
    function check(mode, label) {
        assert.equal(root.dataset.displayMode, mode);
        for (const button of buttons) {
            assert.equal(button['aria-label'], label);
            assert.equal(button['aria-pressed'], String(!!mode));
            assert.equal(button.title, label);
        }
    }
    return { doc, root, buttons, messages, bind, check };
}

test('문서 전체화면에 들어가면 모든 화면의 버튼과 기기에서 종료한 상태가 동기화된다', async () => {
    const { doc, root, buttons, bind, check } = fixture();
    root.requestFullscreen = async () => { doc.fullscreenElement = root; };
    doc.exitFullscreen = async () => { doc.fullscreenElement = null; };
    bind();
    check(undefined, '전체화면');
    buttons[0].tap();
    await Promise.resolve();
    check('fullscreen', '전체화면 종료');
    buttons[2].tap();
    await Promise.resolve();
    check(undefined, '전체화면');
    buttons[4].tap();
    await Promise.resolve();
    doc.fullscreenElement = null;
    doc.dispatchEvent(new Event('fullscreenchange'));
    check(undefined, '전체화면');
});

test('Promise가 없는 WebKit도 변경 이벤트로 전환하고 대기 중 중복 요청을 막는다', () => {
    const { doc, root, buttons, bind, check } = fixture();
    let requests = 0;
    root.webkitRequestFullscreen = () => { requests++; };
    doc.webkitExitFullscreen = () => { doc.webkitFullscreenElement = null; };
    bind();
    buttons[1].tap();
    buttons[1].tap();
    assert.equal(requests, 1);
    doc.webkitFullscreenElement = root;
    doc.dispatchEvent(new Event('webkitfullscreenchange'));
    check('fullscreen', '전체화면 종료');
    buttons[3].tap();
    doc.dispatchEvent(new Event('webkitfullscreenchange'));
    check(undefined, '전체화면');
});

test('전체화면이 없거나 비활성인 브라우저는 화면 맞춤을 직접 켜고 끈다', () => {
    for (const disabled of [true, false]) {
        const { doc, root, buttons, bind, check } = fixture();
        if (disabled) {
            doc.fullscreenEnabled = false;
            root.requestFullscreen = doc.exitFullscreen = () => assert.fail();
        }
        bind();
        check(undefined, '화면 맞춤');
        buttons[0].tap();
        check('fit', '화면 맞춤 해제');
        buttons[4].tap();
        check(undefined, '화면 맞춤');
    }
});

test('거절, 동기 예외, WebKit 오류는 한 번만 화면 맞춤으로 전환한다', async () => {
    for (const reason of ['denied', 'throw', 'webkit']) {
        const { doc, root, buttons, messages, bind, check } = fixture();
        if (reason === 'webkit') {
            root.webkitRequestFullscreen = doc.webkitExitFullscreen = () => {};
        } else {
            root.requestFullscreen = () => {
                if (reason === 'throw') throw new Error();
                return Promise.reject(new Error());
            };
            doc.exitFullscreen = () => {};
        }
        bind();
        buttons[0].tap();
        await Promise.resolve();
        doc.dispatchEvent(new Event(reason === 'webkit' ? 'webkitfullscreenerror' : 'fullscreenerror'));
        check('fit', '화면 맞춤 해제');
        assert.equal(messages.length, 1);
        buttons[2].tap();
        check(undefined, '화면 맞춤');
    }
});

test('전체화면 종료가 거절되면 실제 전체화면 상태를 유지한다', async () => {
    const { doc, root, buttons, messages, bind, check } = fixture();
    doc.fullscreenElement = root;
    root.requestFullscreen = () => {};
    doc.exitFullscreen = async () => { throw new Error(); };
    bind();
    buttons[1].tap();
    await Promise.resolve();
    check('fullscreen', '전체화면 종료');
    assert.equal(messages.length, 1);
});
