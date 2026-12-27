import assert from 'node:assert/strict';
import { CATALOG } from '../src/data/presets.js';
import { decodeLesson } from '../src/data/shareCodec.js';

export async function checkLibrary(browser, base) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(15000);
    const el = selector => page.locator(selector);
    const click = id => el('#btn-' + id).click();
    const text = id => el('#' + id).innerText();
    const tab = name => el('[data-view="' + name + '"]').click();
    const filter = key => el('[data-filter="' + key + '"]').click();
    const pack = id => el('[data-pack="' + id + '"]');
    const cards = el('#teacher-presets .shelf-card');
    const preview = el('#library-preview button');
    const urlPack = async () => decodeLesson(new URL(await el('#share-url').inputValue()).hash.slice(8)).currentPack;
    await page.addInitScript(() => {
        let seed = 120;
        Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    });
    async function playHint() {
        await click('hint');
        if (!await el('.tile-hint').count()) {
            await click('shuffle');
            await click('hint');
        }
        const tiles = await el('.tile-hint').evaluateAll(nodes => nodes.map(t => [t.dataset.r, t.dataset.c]));
        assert.equal(tiles.length, 2);
        const oldScore = await text('ui-score');
        for (const [r, c] of tiles) await el('[data-r="' + r + '"][data-c="' + c + '"]').tap();
        await page.waitForFunction(old => document.querySelector('#ui-score').innerText !== old &&
            document.querySelector('#game-board').getAttribute('aria-busy') === 'false', oldScore);
    }
    await page.goto(base.href);
    await el('.mode-btn[aria-pressed=true]').waitFor();
    await click('open-teacher');
    for (const grade of [3, 4, 5, 6]) {
        await filter(grade);
        assert.equal(await cards.count(), 12);
    }
    await el('#library-search').fill('고양이');
    assert.ok(await pack('g3_animals').count());
    await el('#library-search').fill('elephant');
    assert.equal(await cards.count(), 1);
    await el('.shelf-pin').click();
    await tab('favorites');
    assert.equal(await cards.count(), 1);
    await pack('special_longzoo').click();
    await click('library-apply');
    await page.reload();
    await el('#ui-pack-name').getByText('동물 박사').waitFor();
    await click('open-teacher');
    assert.equal(await cards.count(), 12);
    assert.equal(await el('.shelf-pin[aria-pressed=true]').count(), 1);
    await tab('grade');
    assert.match(await text('library-recent'), /동물 박사/);
    await click('multi');
    await filter(3);
    await pack('g3_animals').click();
    assert.ok(await el('#btn-library-apply').isDisabled());
    await filter(4);
    await pack('g4_school').click();
    await click('peek');
    assert.equal(await preview.count(), 12);
    const drawn = await preview.allTextContents();
    await click('library-share');
    assert.equal(await el('#share-qr svg').count(), 1);
    const mixed = await urlPack();
    assert.equal(mixed.id, 'mix');
    assert.deepEqual(mixed.words.map(w => w.emoji + ' ' + w.en + w.ko), drawn);
    await click('back-teacher');
    assert.deepEqual(await preview.allTextContents(), drawn);
    await click('edit-set');
    await click('edit-back');
    assert.deepEqual(await preview.allTextContents(), drawn);
    await click('library-apply');
    assert.match(await text('ui-pack-name'), /2세트 섞기/);
    await click('open-teacher');
    await tab('mine');
    await el('#library-caption button').click();
    await el('#teacher-pack-title').fill('우리 반 여행');
    await el('#teacher-word-input').fill('HELICOPTER\nRESTAURANT,식당\nWATERFALL,폭포');
    await click('apply-pack');
    await page.reload();
    await el('#ui-pack-name').getByText('우리 반 여행').waitFor();
    await el('[data-mode=quiz]').click();
    await el('[data-time="0"]').click();
    await click('start-game');
    assert.doesNotMatch(await text('ui-target-cards'), /HELICOPTER|RESTAURANT|WATERFALL/);
    assert.match(await text('ui-target-cards'), /10글자/);
    assert.equal(await el('.long-clue i').count(), 26);
    for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1280, 720]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => document.fonts.ready);
        assert.ok(await el('#ui-target-cards .long-clue, #game-board, .mission-strip').evaluateAll(nodes =>
            nodes.every(n => n.scrollWidth <= n.clientWidth + 1)), '긴 단어 퀴즈 너비 ' + width);
        assert.equal(await el('.alpha-tile').count(), 100);
    }
    await click('home-from-game');
    await el('[data-mode=easy]').click();
    await click('open-teacher');
    await tab('mine');
    assert.match(await text('teacher-presets'), /우리 반 여행/);
    await tab('grade');
    await filter(5);
    await click('random-grade');
    assert.equal(await preview.count(), 12);
    await click('weak');
    assert.match(await text('library-selection'), /5학년 약한 단어/);
    assert.equal(await preview.count(), 12);
    await click('boss-list');
    assert.equal(await el('#boss-choices button').count(), 4);
    await el('#boss-choices button').first().click();
    await click('library-share');
    assert.equal((await urlPack()).id, 'boss-5-1');
    await click('close-share');
    await click('library-apply');
    console.log('학년, 검색, 즐겨찾기, 최근, 섞기, 동일 QR, 맞춤 저장, 학년 총정리, 약한 단어, 긴 퀴즈 통과');

    await click('start-game');
    assert.match(await text('ui-cleared-count'), /체력 6\/6/);
    assert.ok(await el('#jelly-boss').isVisible());
    for (let i = 1; i <= 6; i++) {
        await playHint();
        assert.ok((await el('#ui-cleared-count').textContent()).endsWith((6 - i) + '/6'));
    }
    await el('#screen-result').waitFor();
    assert.match(await text('res-heading'), /보스 격파/);
    await click('replay');
    assert.match(await text('ui-cleared-count'), /체력 6\/6/);
    await click('finish-early');
    assert.doesNotMatch(await text('res-heading'), /보스 격파/);
    await click('result-home');
    await page.reload();
    await el('.mode-btn[aria-pressed=true]').waitFor();
    await el('[data-time="0"]').click();
    await click('open-teacher');
    await click('boss-list');
    assert.match(await text('boss-choices'), /👑 성공/);
    await tab('special');
    await filter('계절 행사');
    assert.equal(await cards.count(), 4);
    await pack('special_summer').click();
    await click('library-apply');
    await click('start-game');
    for (let i = 0; i < 15 && !Number(await text('magnet-count')); i++) await playHint();
    await click('finish-early');
    assert.match(await text('res-mission'), /행사 도장/);
    await click('result-home');
    await page.reload();
    await el('.mode-btn[aria-pressed=true]').waitFor();
    await el('[data-time="0"]').click();
    await click('open-teacher');
    assert.match(await pack('special_summer').innerText(), /행사 도장/);
    console.log('보스전 여섯 번 직접 교환, 재도전, 왕관과 계절 행사 도장 저장 통과');
    await page.setViewportSize({ width: 320, height: 568 });
    for (const id of ['rhyme', 'phonics', 'pairs', 'opposites']) {
        await filter('소리와 철자');
        await pack('special_' + id).click();
        await click('library-apply');
        await click('start-game');
        assert.ok(await el('#jelly-boss').isHidden());
        await click('wordlist');
        assert.equal(await el('#wordlist-items.paired-words button').count(), 12);
        assert.equal(await el('#wordlist-items mark').count(), id === 'opposites' ? 0 : 12);
        await click('close-wordlist');
        await click('home-from-game');
        await click('open-teacher');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [index, id] of ['longschool', 'longcity', 'longzoo', 'longworld'].entries()) {
        await filter('긴 단어');
        await pack('special_' + id).click();
        await click('library-apply');
        if (index === 2) await el('[data-mode=listen]').click();
        if (index === 3) await el('[data-mode=easy]').click();
        await click('start-game');
        if (index === 2) assert.match(await text('ui-target-cards'), /글자 듣기/);
        assert.equal(await el('.alpha-tile').count(), (index + 7) ** 2);
        await click('wordlist');
        assert.ok(await el('#wordlist-items.wide-words button').evaluateAll(nodes => nodes.length === 12 &&
            nodes.every(n => n.scrollWidth <= n.clientWidth + 1)));
        await click('close-wordlist');
        await playHint();
        await click('shuffle');
        assert.equal(await el('.alpha-tile').count(), (index + 7) ** 2);
        await click('finish-early');
        await click('result-book');
        assert.ok(await el('#book-stickers button:enabled').count() >= 1);
        await click('close-book');
        await click('result-home');
        await click('open-teacher');
    }
    await tab('grade');
    await filter(3);
    await pack('g3_animals').click();
    await click('library-apply');
    // 이전 수업에서 이미 단원 세 개를 모은 기기의 추천 경로를 검사한다.
    const learned = CATALOG.slice(0, 3).flatMap(p => p.words.map(w => w.en));
    await page.evaluate(words => localStorage.setItem('vocapang_stickers_v1', JSON.stringify({
        words: Object.fromEntries(words.map(w => [w, 1])), badges: [],
    })), learned);
    await page.reload();
    await el('.mode-btn[aria-pressed=true]').waitFor();
    await click('open-teacher');
    assert.match(await pack('g3_animals').innerText(), /★★★/);
    await click('close-library');
    await click('start-game');
    assert.equal(await el('.alpha-tile').count(), 36);
    await click('finish-early');
    await click('next-boss');
    assert.match(await text('mission-title'), /보스/);
    assert.deepEqual(errors, []);
    await page.close();
    console.log('7~10칸 실제 터치, 섞기, 도감 복원, 6칸 복귀와 단원별 보스 추천 통과');
}
