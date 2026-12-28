// dist 또는 로컬 정적 서버의 저장소 루트를 GitHub Pages와 같은 하위 경로에서 검사한다.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { preview } from 'vite';
import { chromium } from 'playwright';
import { checkBattles } from './check-battle.mjs';
import { checkFullscreen } from './check-fullscreen.mjs';
import { checkLibrary } from './check-library.mjs';

const server = process.env.STATIC_PORT ? null : await preview({ base: '/VocaPang/', preview: { host: '127.0.0.1', port: 0 } });
const base = new URL('/VocaPang/', server?.resolvedUrls.local[0] ?? 'http://127.0.0.1:' + Number(process.env.STATIC_PORT));
const systemBrowser = existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined;
let browser;

try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || systemBrowser });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // 화면을 옮기거나 새로고침할 때 브라우저가 스스로 취소한 요청은 실패로 세지 않는다.
    page.on('requestfailed', r => {
        if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(r.url());
    });
    page.on('response', r => {
        if (r.status() >= 400 || !r.url().startsWith(base.href)) errors.push(r.url());
    });
    page.setDefaultTimeout(10000);
    const el = selector => page.locator(selector);
    const click = id => el('#btn-' + id).click();
    const text = id => el('#' + id).innerText();
    async function checkFont(selector, family, weight) {
        const font = await el(selector).first().evaluate(element => {
            const style = getComputedStyle(element);
            return [style.fontFamily.split(',')[0].replaceAll('"', ''), style.fontWeight];
        });
        assert.deepEqual(font, [family, String(weight)], selector);
    }

    await page.goto(base.href);
    await el('.mode-btn[aria-pressed=true]').waitFor();
    assert.equal(await page.locator('main svg, [role=dialog] svg').count(), 4);
    assert.ok(await page.evaluate(async () => {
        const faces = ['400 16px Jua', '600 16px Fredoka', '700 16px Fredoka', '600 16px "Noto Sans KR"'];
        const loaded = await Promise.all(faces.map(font => document.fonts.load(font, 'ABC보카팡')));
        return loaded.every(group => group.length > 0);
    }));
    assert.equal(await text('ui-pack-name'), '동물 친구들');
    assert.equal(await text('ui-pack-grade'), '3학년');
    assert.equal(await text('ui-pack-count'), '12단어');
    assert.equal(await el('[data-mode=easy]').getAttribute('aria-pressed'), 'true');
    assert.equal(await el('[data-time="90"]').getAttribute('aria-pressed'), 'true');
    await el('.home-top [data-ys-install]').waitFor();
    await el('.home-top [data-qr]').click();
    await el('.yq-qr').waitFor();
    assert.ok(await el('.yq-qr').evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }));
    await page.keyboard.press('Escape');
    assert.equal(await el('.yq-qr').count(), 0);
    await click('collection');
    assert.equal(await text('book-count'), '0 / 12');
    assert.equal(await el('#book-stickers button:disabled').count(), 12);
    await page.keyboard.press('Escape');
    await el('#modal-book').waitFor({ state: 'hidden' });
    await click('open-briefing');
    await el('#modal-briefing').waitFor();
    await page.keyboard.press('Escape');
    await click('open-teacher');
    assert.equal(await el('#teacher-presets .shelf-card').count(), 12);
    await el('[data-filter="4"]').click();
    await el('[data-pack=g4_school]').click();
    assert.equal(await el('#teacher-presets .shelf-card[aria-pressed=true]').count(), 1);
    await click('library-apply');
    assert.equal(await text('ui-pack-name'), '교실 물건');
    assert.equal(await text('ui-pack-grade'), '4학년');
    await click('start-game');
    assert.match(await text('mission-title'), /학교 가방/);
    await click('home-from-game');
    await click('open-teacher');
    await click('edit-set');
    assert.match(await el('#teacher-pack-title').inputValue(), /4학년 1단원/);
    await el('#teacher-pack-title').fill('내 단어장');
    await el('#teacher-word-input').fill('CAT\nDOG,강아지,🐕‍🦺\nYELLOW,Yellow,🟡');
    await click('apply-pack');
    await page.reload();
    await el('#ui-pack-name').getByText('내 단어장').waitFor();
    assert.equal(await text('ui-pack-grade'), '');
    assert.equal(await text('ui-pack-count'), '3단어');
    await el('[data-mode=quiz]').click();
    await el('[data-time="0"]').click();
    await click('start-game');
    const savedQuiz = await text('ui-target-cards');
    assert.doesNotMatch(savedQuiz, /CAT|DOG|YELLOW/i);
    assert.match(savedQuiz, /3글자\s+C _ _/);
    assert.match(savedQuiz, /강아지\s+D _ _/);
    assert.match(savedQuiz, /6글자\s+Y _ _ _ _ _/);
    await click('home-from-game');
    await click('home-freemove');
    await click('open-teacher');
    await click('edit-set');
    await el('#teacher-pack-title').fill('교실 🐣');
    await el('#teacher-word-input').fill('CAT,고양이,🐱\nDOG,,🐕‍🦺\nWINTER,<b>겨울</b>,⛄');
    await click('share');
    const url = await el('#share-url').inputValue();
    assert.ok(url.startsWith(base.href + '#lesson='));
    // SVG를 실제 픽셀로 렌더링하고 독립적인 디코더로 값을 확인한다.
    await page.addScriptTag({ path: 'node_modules/jsqr/dist/jsQR.js' });
    const decoded = await el('#share-qr svg').evaluate(async svg => {
        const image = new Image();
        image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.outerHTML);
        await image.decode();
        const canvas = document.createElement('canvas');
        const n = svg.viewBox.baseVal.width * 6;
        canvas.width = canvas.height = n;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0, n, n);
        return window.jsQR(ctx.getImageData(0, 0, n, n).data, n, n)?.data;
    });
    assert.equal(decoded, url);
    for (const legacy of ['vocapang.html', 'vocapang_game.html']) {
        await page.goto(base.href + legacy + '?class=3' + new URL(url).hash, { waitUntil: 'commit' });
        await page.waitForURL(base.href + 'index.html?class=3' + new URL(url).hash);
        await el('#ui-pack-name').getByText('교실 🐣').waitFor();
        assert.equal(await el('[data-mode=quiz]').getAttribute('aria-pressed'), 'true');
        assert.match(await text('btn-home-freemove'), /완성 시만/);
    }
    console.log('글꼴, 대화상자, 저장, 공유 링크, QR 판독, 이전 주소 2개 통과');

    await click('start-game');
    assert.equal(await text('ui-timer'), '∞');
    assert.match(await text('mission-title'), /단어 보물/);
    assert.equal(await el('#ui-target-cards button').count(), 3);
    const sharedQuiz = await text('ui-target-cards');
    assert.doesNotMatch(sharedQuiz, /CAT|DOG|WINTER/i);
    assert.match(sharedQuiz, /고양이\s+C _ _/);
    assert.match(sharedQuiz, /🐕‍🦺\s+3글자\s+D _ _/);
    assert.match(sharedQuiz, /W _ _ _ _ _/);
    console.log('저장된 단어장과 공유 퀴즈에서 뜻 생략·정답 중복·한글 힌트 표시 통과');
    assert.equal(await el('#ui-target-cards b').count(), 0);
    await checkFont('.game-nav button', 'Jua', 400);
    await checkFont('#screen-game .scoreboard > div > :first-child', 'Jua', 400);
    await checkFont('.tools button', 'Jua', 400);
    await checkFont('#mascot-speech', 'Noto Sans KR', 580);
    await checkFont('#ui-score', 'Fredoka', 600);
    await checkFont('#ui-target-cards .font-alpha', 'Fredoka', 600);
    await checkFont('.alpha-tile', 'Fredoka', 600);
    await el('[data-r="0"][data-c="0"]').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await el('[data-r="0"][data-c="1"]:focus').count(), 1);
    await click('wordlist');
    assert.equal(await el('#wordlist-items button').count(), 3);
    assert.equal(await el('#wordlist-items b').count(), 0);
    await page.keyboard.press('Escape');
    await click('home-from-game');
    await page.goto(base.href);
    await page.reload();
    await el('#ui-pack-name').getByText('내 단어장').waitFor();

    const sizes = [
        [320, 568], [412, 721], [414, 736], [390, 821], [390, 844], [412, 915], [768, 1024],
        [568, 320], [667, 375], [844, 390], [740, 600], [800, 600], [1024, 768], [1280, 720], [1920, 1080],
    ];
    for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction(wide => {
            const image = document.querySelector('.playground-hero img');
            return image.complete && image.naturalWidth > 0 && image.currentSrc.includes('hero-wide') === wide;
        }, width > height);
        assert.ok(await el('.home-panel').evaluate(panel => {
            const rect = panel.getBoundingClientRect();
            return rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
        }), `홈 설정 영역 ${width}×${height}`);
        await click('start-game');
        await page.evaluate(() => document.fonts.ready);
        assert.match(await text('ui-target-cards'), /CAT/);
        assert.equal(await el('#game-board .alpha-tile').count(), 36);
        assert.equal(await el('#game-board').evaluate(b => getComputedStyle(b).gridTemplateColumns.split(' ').length), 6);
        assert.ok(await el('#game-board').evaluate(b => {
            const rect = b.getBoundingClientRect();
            return rect.left >= 0 && rect.right <= innerWidth && document.body.scrollWidth <= innerWidth;
        }));
        assert.ok(await el('.tools').evaluate(t => t.getBoundingClientRect().bottom <= innerHeight),
            `게임 도구 영역 ${width}×${height}`);
        assert.ok(await el('#screen-game').evaluate(game => game.scrollHeight <= game.clientHeight + 1 &&
            document.documentElement.scrollHeight <= innerHeight + 1), `게임 화면 높이 ${width}×${height}`);
        const labels = el('.game-nav, .tools, .game-nav button, .tools button, .mission-strip, #ui-target-cards .font-alpha');
        assert.ok(await labels.evaluateAll(nodes => nodes.every(node => node.scrollWidth <= node.clientWidth + 1)),
            `게임 버튼과 영단어 너비 ${width}×${height}`);
        assert.ok(await el('#ui-target-cards .font-alpha').evaluateAll(words => words.length === 3 &&
            words.every(word => word.clientHeight <= parseFloat(getComputedStyle(word).lineHeight) + 1)),
            `영단어 한 줄 표시 ${width}×${height}`);
        await click('home-from-game');
    }
    console.log(`모바일, 태블릿, 전자칠판 ${sizes.length}개 해상도의 홈·게임판과 공유 설정 복원 통과`);

    await page.setViewportSize({ width: 1024, height: 768 });
    await el('[data-mode=listen]').click();
    await click('start-game');
    assert.match(await text('ui-target-cards'), /글자 듣기/);
    await click('sound-toggle');
    assert.match(await text('btn-sound-toggle'), /느리게/);
    await page.setViewportSize({ width: 740, height: 600 });
    assert.ok(await el('.game-nav').evaluate(nav => nav.scrollWidth <= nav.clientWidth + 1), '느리게 버튼 너비');
    await page.setViewportSize({ width: 1024, height: 768 });
    await el('#ui-target-cards button').first().click();
    await click('sound-toggle');
    assert.match(await text('btn-sound-toggle'), /음소거/);
    await page.keyboard.press('p');
    await el('#modal-pause').waitFor();
    await checkFont('#modal-pause h3', 'Jua', 400);
    const paused = await text('ui-timer');
    await page.waitForTimeout(1100);
    assert.equal(await text('ui-timer'), paused);
    await click('resume-game');
    await click('shuffle');
    await click('hint');
    const hints = await el('.tile-hint').evaluateAll(tiles => tiles.map(t => `[data-r="${t.dataset.r}"][data-c="${t.dataset.c}"]`));
    assert.equal(hints.length, 2);
    for (const selector of hints) await el(selector).tap();
    await page.waitForFunction(() => Number(document.querySelector('#ui-score').textContent.replaceAll(',', '')) > 0);
    await click('finish-early');
    await el('#screen-result').waitFor();
    await checkFont('#screen-result h2', 'Jua', 400);
    await checkFont('#res-score', 'Fredoka', 600);
    const score = await text('res-score');
    assert.equal(await text('ui-score'), score);
    assert.ok(await el('#res-review-cleared button').count() > 0);
    await click('result-book');
    assert.match(await text('book-badges'), /첫 단어/);
    const collected = await el('#book-stickers button:enabled').count();
    assert.ok(collected >= 1);
    await click('close-book');
    await click('play-all-tts');
    await click('play-all-tts');
    await click('replay');
    assert.equal(await text('ui-score'), '0');
    await click('home-from-game');
    await page.reload();
    await el('.mode-btn[aria-pressed=true]').waitFor();
    assert.equal(await text('ui-best-score'), score);
    await click('collection');
    assert.equal(await el('#book-stickers button:enabled').count(), collected);
    await click('close-book');
    assert.deepEqual(errors, []);
    console.log('리스닝, 소리 전환, 일시정지, 힌트, 터치 교환, 득점, 복습, 재시작, 최고 점수 복원 통과');
    // 외부 데이터나 개발용 게임 조작 없이 화면의 힌트와 터치로 한 미션을 완주한다.
    await page.addInitScript(() => {
        let seed = 745;
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(base.href);
    await el('.mode-btn[aria-pressed=true]').waitFor();
    await click('open-teacher');
    await el('[data-filter="3"]').click();
    await el('[data-pack=g3_animals]').click();
    await click('library-apply');
    await click('start-game');
    let usedMagnet = false, sawFever = false;
    for (let i = 0; i < 12 && !(usedMagnet && sawFever); i++) {
        if (!usedMagnet && await el('#btn-magnet.charged').count()) {
            const magnets = Number(await text('magnet-count'));
            await el('#btn-magnet').tap();
            assert.equal(Number(await text('magnet-count')), magnets - 1);
            usedMagnet = true;
        } else {
            await click('hint');
            if (!await el('.tile-hint').count()) {
                await click('shuffle');
                await click('hint');
            }
        }
        const tiles = await el('.tile-hint').evaluateAll(nodes => nodes.map(t => [t.dataset.r, t.dataset.c]));
        assert.equal(tiles.length, 2);
        const last = await text('ui-score');
        for (const [r, c] of tiles) await el('[data-r="' + r + '"][data-c="' + c + '"]').tap();
        await page.waitForFunction(old => document.querySelector('#ui-score').innerText !== old &&
            document.querySelector('#game-board').getAttribute('aria-busy') === 'false', last);
        sawFever ||= Boolean(await el('body.fever-on').count());
    }
    assert.ok(usedMagnet && sawFever);
    assert.equal(await el('.game-effect').count(), 0);
    await click('finish-early');
    assert.equal(await el('body.fever-on').count(), 0);
    assert.match(await text('res-mission'), /보물상자 [1-9]/);
    assert.deepEqual(errors, []);
    console.log('도감 복원, 동작 줄이기, 미션 완주, 자석 사용과 피버 통과');

    // 첫 온라인 접속에서 모듈과 글꼴을 받은 기기로 재접속한다.
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.context().setOffline(true);
    await page.reload();
    await el('.mode-btn[aria-pressed=true]').waitFor();
    await click('collection');
    assert.ok(await el('#book-stickers button:enabled').count() > 0);
    await click('close-book');
    await click('open-teacher');
    await el('[data-view=special]').click();
    assert.equal(await el('#teacher-presets .shelf-card').count(), 12);
    await click('close-library');
    await click('start-game');
    assert.equal(await el('#game-board .alpha-tile').count(), 36);
    await click('home-from-game');
    await click('duel');
    await el('[data-act=start]').click();
    assert.equal(await el('#my-board button').count(), 36);
    await el('#duel-exit').click();
    await page.context().setOffline(false);
    assert.deepEqual(errors, []);
    console.log('오프라인 재접속, 스티커 유지와 게임 시작 통과');
    await page.close();
    await checkFullscreen(browser, base);
    await checkLibrary(browser, base);
    await checkBattles(browser, base);
} finally {
    await browser?.close();
    await server?.close();
}
