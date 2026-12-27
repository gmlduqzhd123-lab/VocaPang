import { setInfo } from '../data/presets.js';
import { BOSS_GOAL, bossReady, rating } from '../core/library.js';
import { state } from '../state.js';
import { ACHIEVEMENTS, mastery } from '../data/progress.js';
import { sound } from '../audio/soundEngine.js';
import { $, escapeText } from './dom.js';
import { openModal } from './modals.js';
import { packSummary, stopReadAllTTS } from './renderer.js';

export function openCollection() {
    stopReadAllTTS();
    const { words, badges } = state.progress;
    const pack = state.currentPack;
    const collected = pack.words.filter(w => words[w.en]).length;
    $('book-title').textContent = packSummary(pack).label;
    $('book-count').textContent = collected + ' / ' + pack.words.length;
    $('book-progress').max = pack.words.length;
    $('book-progress').value = collected;
    $('badge-count').textContent = badges.length + ' / ' + ACHIEVEMENTS.length;
    $('book-badges').innerHTML = ACHIEVEMENTS.map(([id, icon, name, hint]) =>
        `<div class="${badges.includes(id) ? 'earned' : ''}"><span>${icon}</span><b>${name}</b><small>${hint}</small></div>`
    ).join('');
    const stickers = document.createDocumentFragment();
    for (const w of pack.words) {
        const count = words[w.en] || 0;
        const sticker = document.createElement('button');
        sticker.type = 'button';
        sticker.style.setProperty('--letters', w.en.length);
        sticker.disabled = !count;
        if (count) {
            const level = mastery(count);
            sticker.innerHTML = `<span>${escapeText(w.emoji)}</span><b class="font-alpha">${w.en}</b>
                <span>${escapeText(w.ko)}</span><small>${'★'.repeat(level)}${'☆'.repeat(3 - level)} · ${count}회</small>`;
            sticker.addEventListener('click', () => sound.speakWord(w.en));
        } else {
            sticker.innerHTML = '<span>?</span>미발견';
        }
        stickers.appendChild(sticker);
    }
    $('book-stickers').replaceChildren(stickers);
    $('book-save-info').textContent = state.progressSaved
        ? '이 기기의 같은 브라우저에서 모은 기록이에요. 수업 링크에는 포함되지 않아요.'
        : '기기에 저장할 수 없어 지금 화면에서만 기록이 유지돼요.';
    openModal('modal-book');
}

export function renderAwards(bonus, best) {
    const summary = ['보물상자 ' + state.missions + '개'];
    const info = setInfo(state.currentPack);
    const challenge = $('btn-next-boss');
    challenge.hidden = true;
    $('res-heading').textContent = '수업 미션 완료!';
    if (state.isBoss) {
        const won = state.bossHits === BOSS_GOAL;
        $('res-heading').textContent = won ? '👑 보스 격파!' : '보스전 복습';
        summary.unshift('직접 성공 ' + state.bossHits + '/' + BOSS_GOAL + (won ? ' · 왕관 획득' : ''));
    } else if (info) {
        const { count, stars } = rating(info, state.progress.words);
        summary.push('★'.repeat(stars) + '☆'.repeat(3 - stars) + ' ' + count + '/12 수집');
        if (state.seasonal && state.missions > 0) summary.push(info.icon + ' 행사 도장 획득!');
        const group = Math.ceil(info.unit / 3);
        if (info.grade && bossReady(info.grade, group, state.progress.words)) {
            challenge.hidden = false;
            challenge.textContent = '👑 ' + info.grade + '학년 ' + (group * 3 - 2) + '~' + (group * 3) + '단원 보스에 도전!';
        }
    }
    if (best) summary.unshift('🏆 최고 기록!');
    if (bonus) summary.push('남은 아이템 +' + bonus + '점');
    if (state.isFever) summary.push('피버 +' + state.feverBonus + '점');
    for (const [id, icon, name] of ACHIEVEMENTS) {
        if (state.newBadges.includes(id)) summary.push(icon + ' ' + name);
    }
    $('res-mission').textContent = summary.join(' · ');
    $('result-stars').replaceChildren(...Array.from($('result-stars').textContent, (ch, i) => {
        const star = document.createElement('span');
        star.textContent = ch;
        star.style.animationDelay = (100 + i * 180) + 'ms';
        return star;
    }));
}
