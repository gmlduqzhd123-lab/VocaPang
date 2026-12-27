// 게임 내부 상태를 변경하지 않고 실제 화면, 터치, 브라우저 시계로 AI 대결을 검증한다.
import assert from 'node:assert/strict';
import { parsePack, lessonURL } from '../src/data/shareCodec.js';

export async function checkBattles(browser, base) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(12000);
    const el = selector => page.locator(selector);
    const click = selector => el(selector).click();
    const text = selector => el(selector).innerText();
    const menu = action => click('#modal-duel [data-act="' + action + '"]');
    const result = action => click('#duel-result [data-act="' + action + '"]');
    const pick = (key, value) => click('[data-' + key + '="' + value + '"]');
    const now = new Date('2026-04-10T00:00:00Z');
    await page.clock.install({ time: now });
    await page.clock.pauseAt(new Date(+now + 30000));
    const advance = ms => page.clock.runFor(ms);
    // 음성 서비스가 없는 테스트 기기에서도 발화가 끝나는 시점을 정확히 제어한다.
    await page.addInitScript(() => {
        let seed = 2365;
        Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
        let timer;
        Object.defineProperty(window, 'speechSynthesis', { value: {
            getVoices: () => [], cancel: () => clearTimeout(timer),
            speak: utterance => { timer = setTimeout(() => utterance.onend?.(), 1600); },
        } });
    });
    async function play() {
        await click('#duel-hint');
        const hints = await el('#my-board .tile-hint').evaluateAll(ns => ns.map(n => n.dataset.pos));
        assert.equal(hints.length, 2);
        for (const index of hints) await el('#my-board [data-pos="' + index + '"]').tap();
    }
    const league = () => page.evaluate(() => JSON.parse(localStorage.getItem('vocapang_league_v1')));
    try {
        await page.goto(base.href);
        await el('.mode-btn[aria-pressed=true]').waitFor();
        await pick('time', 60);
        await click('#btn-duel');
        assert.equal(await el('[data-rival]').count(), 5);
        await pick('rival', 4);
        await menu('start');
        assert.equal(await el('#my-board').textContent(), await el('#ai-board').textContent());
        await el('#my-board [data-pos="0"]').focus();
        await page.keyboard.press('ArrowRight');
        assert.ok(await el('#my-board [data-pos="1"]:focus').count());
        await page.keyboard.press('p');
        await advance(8000);
        assert.equal(await text('#duel-time'), '60초');
        assert.equal(await text('#ai-points'), '0');
        await page.keyboard.press('Escape');
        await advance(4700);
        assert.notEqual(await text('#ai-points'), '0');
        assert.equal(await text('#my-points'), '0');
        assert.equal(await page.evaluate(() => localStorage.getItem('vocapang_stickers_v1')), null);
        await page.clock.fastForward(60000);
        await el('#duel-result').waitFor();
        assert.match(await text('#duel-result'), /AI만 완성/);
        assert.equal((await league()).records[0].won, false);
        await result('practice');
        await advance(22000);
        assert.ok(await el('#duel-next').isHidden());
        await play();
        await click('#duel-next');
        assert.equal((await league()).games, 1);
        if (await el('#duel-result').isVisible()) await result('home');
        else await click('#duel-exit');
        console.log('AI 실제 득점, 정지, 시간 종료, 패배, 약한 단어 복습과 도감 분리 통과');

        await click('#btn-duel');
        await pick('match', 'attack');
        await pick('strength', 'mild');
        await pick('rival', 0);
        await menu('start');
        for (const [width, height] of [[320,568],[568,320],[390,844],[768,1024],[1280,720],[1920,1080]]) {
            await page.setViewportSize({ width, height });
            await page.evaluate(() => document.fonts.ready);
            assert.equal(await el('#ai-board').isVisible(), width >= 768);
            assert.ok(await el('#screen-arena').evaluate(a => a.scrollWidth <= a.clientWidth + 1 &&
                a.scrollHeight <= a.clientHeight + 1), '대결 게임판 크기 ' + width);
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await play();
        await advance(1800);
        await play();
        await advance(1800);
        assert.match(await text('#duel-item'), /100%/);
        await click('#duel-item');
        const frozenTime = await text('#duel-time');
        await advance(9000);
        assert.equal(await text('#duel-time'), frozenTime);
        await pick('power', 'ice');
        assert.equal(await el('#ai-board .frozen').count(), 3);
        await advance(2250);
        assert.equal(await el('#ai-board .frozen').count(), 0);
        await click('#duel-pause');
        await menu('stop');
        assert.equal((await league()).games, 1);
        await result('replay');
        assert.equal(await text('#my-points'), '0');
        await click('#duel-exit');
        console.log('화면 6종, 두 보드 표시, 터치, 공격 충전·정지·해제와 재시작 통과');

        await pick('mode', 'quiz');
        await click('#btn-duel');
        await pick('match', 'speed');
        await menu('start');
        for (let i = 0; i < 5; i++) {
            assert.doesNotMatch(await text('#duel-objective'), /[A-Z]{3}/);
            await play();
            assert.match(await text('#duel-objective'), /[A-Z]{3}/);
            await click('#duel-next');
        }
        assert.match(await text('#duel-result'), /승리/);
        assert.equal((await league()).wins[0], 1);
        await result('league');
        await pick('equip', 0);
        await page.reload();
        await el('.mode-btn[aria-pressed=true]').waitFor();
        await click('#btn-league');
        assert.equal(await el('[data-equip="0"]').getAttribute('aria-pressed'), 'true');
        await menu('dismiss');
        await pick('mode', 'listen');
        await click('#btn-team');
        await el('#team-turns').focus();
        await page.keyboard.press('Home');
        await pick('rival', 4);
        await menu('start');
        assert.match(await text('#duel-time'), /1\/10/);
        await advance(1300);
        assert.match(await text('#duel-hand'), /들어 보세요/);
        await advance(700);
        assert.match(await text('#duel-hand'), /AI 교환까지/);
        await play();
        assert.ok(await el('#duel-next').isVisible());
        await advance(15000);
        assert.match(await text('#duel-time'), /1\/10/);
        await click('#duel-next');
        await advance(6500);
        assert.match(await text('#my-stat'), /피해 [12]/);
        await click('#duel-next');
        for (let i = 2; i < 10; i++) {
            await advance(1800);
            await play();
            await click('#duel-next');
        }
        assert.match(await text('#duel-result'), /우리 반 승리/);
        assert.equal((await league()).games, 3);
        await result('next-rival');
        assert.equal(await el('[data-rival="0"]').getAttribute('aria-pressed'), 'true');
        await menu('dismiss');
        await result('home');
        console.log('퀴즈 5문제, 승리, 리그 보상 장착과 복원, 발화 대기, 우리 반 10명 교대 통과');

        const pack = parsePack('열 칸', 'RESTAURANT\nHELICOPTER\nWATERFALL');
        await page.goto(lessonURL(base.href, pack, { timeLimit: 60, allowFreeMove: false, mode: 'quiz' }));
        await click('#btn-duel');
        await pick('match', 'score');
        await menu('start');
        assert.equal(await el('#my-board button').count(), 100);
        assert.doesNotMatch(await text('#duel-objective'), /RESTAURANT|HELICOPTER|WATERFALL/);
        await play();
        await advance(1800);
        assert.notEqual(await text('#my-points'), '0');
        await click('#duel-exit');
        await click('#btn-start-game');
        assert.equal(await el('#game-board .alpha-tile').count(), 100);
        await click('#btn-home-from-game');
        await click('#btn-duel');
        await menu('start');
        await page.clock.fastForward(61000);
        assert.match(await text('#duel-time'), /결승/);
        await play();
        await click('#duel-next');
        assert.match(await text('#duel-result'), /마지막 한 단어/);
        assert.deepEqual(errors, []);
        console.log('공유 맞춤 10칸, 퀴즈 정답 보호, 혼자하기 복귀와 동점 결승 통과');
    } finally {
        await page.close();
    }
}
