import { state } from '../state.js';
import { sound } from '../audio/soundEngine.js';
import { WORD_PRESETS } from '../data/presets.js';
import { lessonURL, parsePack, savePackToStorage } from '../data/shareCodec.js';
import { $, escapeText } from './dom.js';
import { packSummary, showToast, syncHomePackUI } from './renderer.js';
import { generateQrSvg } from './qrGenerator.js';

let opener = null;

export function openModal(id) {
    const modal = $(id);
    if (!opener) opener = document.activeElement;
    for (const el of document.querySelectorAll('[role="dialog"]')) {
        el.classList.toggle('hidden', el !== modal);
    }
    $('app-shell').inert = true;
    modal.setAttribute('aria-label', modal.querySelector('h3').textContent);
    modal.querySelector('button')?.focus({ preventScroll: true });
}

export function closeAllModals() {
    for (const el of document.querySelectorAll('[role="dialog"]')) el.classList.add('hidden');
    $('app-shell').inert = false;
    state.pausedByWordlist = false;
    opener?.focus({ preventScroll: true });
    opener = null;
}

export function openPauseModal() {
    if (!state.isPlaying) return;
    state.isPaused = true;
    const bb = $('pause-blackboard-words');
    if (bb) {
        bb.innerHTML = '';
        state.targets.forEach((w) => {
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'w-full bg-emerald-800/80 hover:bg-emerald-700 text-white rounded-xl px-3 py-2 flex items-center justify-between text-xs font-bold transition';
            row.innerHTML = `<span>${escapeText(w.emoji)} <span class="font-alpha text-sm tracking-wider">${w.en}</span></span><span class="text-emerald-200">${escapeText(w.ko)} 🔊</span>`;
            row.addEventListener('click', () => sound.speakWord(w.en));
            bb.appendChild(row);
        });
    }
    openModal('modal-pause');
}

export function openWordlistModal() {
    if (state.isPlaying && !state.isPaused) {
        state.isPaused = true;
        state.pausedByWordlist = true;
    }
    const { label } = packSummary(state.currentPack);
    $('wordlist-title').textContent = `📖 ${label}`;
    const box = $('wordlist-items');
    if (box) {
        box.innerHTML = '';
        state.currentPack.words.forEach((w) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-3d bg-violet-50 hover:bg-violet-100 rounded-xl p-2 border border-violet-200 flex items-center gap-2 text-left';
            btn.innerHTML = `
                <span class="text-lg">${escapeText(w.emoji)}</span>
                <div class="min-w-0">
                    <div class="font-alpha text-xs font-bold text-slate-800 truncate">${w.en}</div>
                    <div class="text-[10px] font-bold text-violet-600 truncate">${escapeText(w.ko)}</div>
                </div>
            `;
            btn.addEventListener('click', () => sound.speakWord(w.en));
            box.appendChild(btn);
        });
    }
    openModal('modal-wordlist');
}

function packWordsToText(words) {
    return words.map((w) => `${w.en},${w.ko},${w.emoji}`).join('\n');
}

export function openTeacherModal() {
    const presetsWrap = $('teacher-presets');
    if (presetsWrap) {
        presetsWrap.innerHTML = '';
        WORD_PRESETS.forEach((p) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const { label, grade, count } = packSummary(p);
            btn.className = 'btn-3d text-left rounded-xl border font-bold';
            btn.title = p.title;
            btn.setAttribute('aria-pressed', String(state.currentPack.title === p.title));
            btn.innerHTML = `<span>${escapeText(label)}</span><small>${grade} · ${count}</small>`;
            btn.addEventListener('click', () => {
                sound.playPop();
                for (const option of presetsWrap.children) option.setAttribute('aria-pressed', String(option === btn));
                $('teacher-pack-title').value = p.title;
                $('teacher-word-input').value = packWordsToText(p.words);
            });
            presetsWrap.appendChild(btn);
        });
    }
    $('teacher-pack-title').value = state.currentPack.title;
    $('teacher-word-input').value = packWordsToText(state.currentPack.words);
    openModal('modal-teacher');
}

function readDraft() {
    return parsePack($('teacher-pack-title').value, $('teacher-word-input').value);
}

export function applyCustomWordPack(reset = false) {
    try {
        const pack = reset ? WORD_PRESETS[0] : readDraft();
        state.currentPack = pack;
        if (location.hash.startsWith('#lesson=')) history.replaceState(null, '', location.pathname + location.search);
        syncHomePackUI();
        if (reset) openTeacherModal();
        else closeAllModals();
        sound.playHint();
        const saved = savePackToStorage(pack);
        showToast(saved ? `✅ "${pack.title}" (${pack.words.length}단어) 적용 완료!`
            : '단어장을 적용했어요. 브라우저 저장이 차단되어 새로고침하면 사라져요.');
    } catch (error) {
        showToast(error.message);
    }
}

export function openShareModal() {
    try {
        const pack = readDraft();
        const url = lessonURL(location.href, pack, state);
        const mode = { easy: '스펠링', quiz: '퀴즈', listen: '듣기' }[state.mode];
        const time = state.timeLimit ? state.timeLimit + '초' : '무제한';
        const rule = state.allowFreeMove ? '무조건 교환' : '완성 시만 교환';
        $('share-summary').textContent = `${pack.title} · ${pack.words.length}단어 · ${mode} · ${time} · ${rule}`;
        $('share-url').value = url;
        try {
            $('share-qr').innerHTML = generateQrSvg(url);
        } catch {
            $('share-qr').textContent = 'QR 코드를 만들 수 없어요. 링크를 복사하거나 단어 수를 줄여 주세요.';
        }
        openModal('modal-share');
    } catch (error) {
        showToast(error.message);
    }
}

export async function copyLesson(asLink) {
    const value = asLink ? $('share-url').value
        : `[보카팡 단어장] ${$('teacher-pack-title').value}\n${$('teacher-word-input').value}`;
    try {
        await navigator.clipboard.writeText(value);
    } catch {
        // 클립보드 권한이 없는 전자칠판과 HTTP 환경
        const field = document.createElement('textarea');
        field.value = value;
        field.className = 'fixed top-0 opacity-0';
        document.body.append(field);
        field.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch {}
        field.remove();
        if (!ok) {
            $(asLink ? 'share-url' : 'teacher-word-input').select();
            showToast('자동 복사가 차단됐어요. 선택된 내용을 직접 복사해 주세요.');
            return;
        }
    }
    showToast(asLink ? '수업 링크를 복사했어요!' : '단어장을 복사했어요!');
}
