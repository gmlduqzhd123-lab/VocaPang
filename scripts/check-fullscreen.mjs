import assert from 'node:assert/strict';
import { devices } from 'playwright';

// Android의 실제 Chromium API와 iPhone처럼 문서 전체화면을 쓸 수 없는 경우를 구분한다.
export async function checkFullscreen(browser, base) {
    for (const device of ['Pixel 7', 'iPhone 13', 'iPad Pro 11']) {
        const fit = device === 'iPhone 13';
        const page = await browser.newPage({ ...devices[device], reducedMotion: 'reduce' });
        page.setDefaultTimeout(10000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const button = page.locator('[data-fullscreen]:visible');
        const portrait = fit ? { width: 390, height: 844 } : devices[device].viewport;
        const landscape = { width: portrait.height, height: portrait.width };
        async function rotate(size) {
            await page.setViewportSize(size);
            await page.waitForFunction(({ width, height }) => innerWidth === width && innerHeight === height, size);
        }
        async function check(active, selector) {
            const mode = active ? (fit ? 'fit' : 'fullscreen') : null;
            await page.waitForFunction(mode => (document.documentElement.dataset.displayMode ?? null) === mode, mode);
            assert.equal(await button.count(), 1);
            assert.equal(await button.getAttribute('aria-pressed'), String(active));
            assert.equal(await page.evaluate(() => document.fullscreenElement === document.documentElement), active && !fit);
            const outside = await page.locator('[data-fullscreen]:visible, ' + selector).evaluateAll(nodes => {
                const style = getComputedStyle(document.documentElement);
                const inset = side => parseFloat(style.getPropertyValue('--safe-' + side));
                return nodes.filter(el => {
                    const r = el.getBoundingClientRect();
                    return r.width < 1 || r.height < 1 || r.left < inset('left') - 1 || r.top < inset('top') - 1 ||
                        r.right > innerWidth - inset('right') + 1 || r.bottom > innerHeight - inset('bottom') + 1 ||
                        el.scrollWidth > el.clientWidth + 1;
                }).map(el => el.id || el.className);
            });
            assert.deepEqual(outside, [], device + ' ' + selector);
        }
        try {
            if (fit) {
                await page.addInitScript(() => {
                    Object.defineProperty(document, 'fullscreenEnabled', { value: false });
                });
            }
            await page.goto(base.href);
            await rotate(portrait);
            await page.locator('.mode-btn[aria-pressed=true]').waitFor();
            if (fit) await page.addStyleTag({ content: `
                @media (orientation: portrait) { :root { --safe-top: 47px; --safe-bottom: 34px; } }
                @media (orientation: landscape) { :root { --safe-left: 47px; --safe-right: 47px; --safe-bottom: 21px; } }
            ` });
            await page.evaluate(() => document.fonts.ready);
            assert.equal(await button.getAttribute('aria-label'), fit ? '화면 맞춤' : '전체화면');
            await button.tap();
            await check(true, '.home-top, .home-panel');
            await page.tap('[data-time="0"]');
            await page.tap('#btn-start-game');
            const board = page.locator('#game-board');
            const letters = await board.textContent();
            assert.equal(await board.locator('.alpha-tile').count(), 36);
            await check(true, '.game-nav, #game-board, .tools');
            await rotate(landscape);
            await check(true, '.game-nav, #game-board, .tools');
            await button.tap();
            await check(false, '.game-nav');
            assert.equal(await board.textContent(), letters);
            await button.tap();
            await check(true, '.game-nav');
            await page.tap('#btn-finish-early');
            await check(true, '#btn-replay, #btn-result-home');
            if (fit) await page.keyboard.press('Escape');
            else await page.evaluate(() => document.exitFullscreen());
            await check(false, '#btn-replay');
            await button.tap();
            await check(true, '#btn-result-home');
            await page.tap('#btn-result-home');
            await check(true, '.home-top, .home-panel');
            await page.tap('#btn-duel');
            await page.tap('#modal-duel [data-act=start]');
            await check(true, '.arena-nav, #my-board, .duel-actions');
            await rotate(portrait);
            await check(true, '.arena-nav, #my-board, .duel-actions');
            await button.tap();
            await check(false, '.arena-nav');
            await page.tap('#duel-pause');
            await page.tap('#modal-duel [data-act=stop]');
            await button.tap();
            await check(true, '#duel-result .replay-actions');
            await page.tap('#duel-result [data-act=home]');
            await check(true, '.home-top');
            await button.tap();
            await check(false, '.home-top');
            assert.deepEqual(errors, []);
            console.log(device, 'Chromium 에뮬레이션 ·', fit ? '화면 맞춤과 안전 여백' : '전체화면', '· 회전, 게임과 복습 통과');
        } finally {
            await page.close();
        }
    }
}
