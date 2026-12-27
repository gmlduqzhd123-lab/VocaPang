import { state } from '../state.js';
import { sound } from '../audio/soundEngine.js';
import { boardSize } from '../core/boardEngine.js';
import { WORD_PRESETS, setInfo } from '../data/presets.js';
import { rememberPack, saveLibrary } from '../data/libraryStore.js';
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

const phonicsTips = {
    special_rhyme: '색칠한 끝소리가 같은 단어를 눌러서 들어 보세요.',
    special_phonics: 'SH, CH, TH로 시작하는 단어의 첫소리를 비교해 보세요.',
    special_pairs: '나란히 놓인 두 단어에서 색칠한 글자만 바꿔 읽어 보세요.',
    special_opposites: '한 줄에 반대말이 한 쌍씩 있어요. 번갈아 눌러 들어 보세요.',
};

function wordWithFocus(id, words, i) {
    const { en } = words[i];
    if (id === 'special_rhyme') return en.slice(0, -2) + '<mark>' + en.slice(-2) + '</mark>';
    if (id === 'special_phonics') return '<mark>' + en.slice(0, 2) + '</mark>' + en.slice(2);
    if (id !== 'special_pairs') return en;
    const pair = words[i % 2 ? i - 1 : i + 1].en;
    return [...en].map((ch, j) => ch === pair[j] ? ch : '<mark>' + ch + '</mark>').join('');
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
        const { words } = state.currentPack;
        const id = setInfo(state.currentPack)?.id;
        $('wordlist-tip').textContent = phonicsTips[id] ?? '시간이 잠시 멈췄어요. 단어를 눌러 발음을 들어 보세요.';
        box.classList.toggle('paired-words', Boolean(phonicsTips[id]));
        box.classList.toggle('wide-words', boardSize(words) > 6);
        box.innerHTML = '';
        words.forEach((w, i) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-3d bg-violet-50 hover:bg-violet-100 rounded-xl p-2 border border-violet-200 flex items-center gap-2 text-left';
            btn.innerHTML = `
                <span class="text-lg">${escapeText(w.emoji)}</span>
                <div class="min-w-0">
                    <div class="font-alpha text-slate-800">${wordWithFocus(id, words, i)}</div>
                    <div class="text-sm font-semibold text-violet-800">${escapeText(w.ko)}</div>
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

let originalPack;
export function openTeacherModal(pack = state.currentPack) {
    originalPack = pack;
    $('teacher-pack-title').value = pack?.title ?? '';
    $('teacher-word-input').value = pack ? packWordsToText(pack.words) : '';
    openModal('modal-teacher');
}

function readDraft() {
    const title = $('teacher-pack-title').value;
    const input = $('teacher-word-input').value;
    // 수정 없이 돌아오면 보스전과 특별 단어장의 규칙을 그대로 유지한다.
    if (originalPack && title === originalPack.title && input === packWordsToText(originalPack.words)) return originalPack;
    return parsePack(title, input);
}

export function applyPack(pack) {
    state.currentPack = pack;
    if (location.hash.startsWith('#lesson=')) history.replaceState(null, '', location.pathname + location.search);
    rememberPack(state.library, pack);
    const stored = saveLibrary(state.library);
    const saved = savePackToStorage(pack);
    syncHomePackUI();
    closeAllModals();
    sound.playHint();
    showToast(saved && stored ? '✅ ' + pack.title + ' · ' + pack.words.length + '단어 적용 완료!'
        : '지금은 적용했지만 기기에 저장하지 못했어요.');
}

export function applyCustomWordPack(reset = false) {
    try {
        applyPack(reset ? WORD_PRESETS[0] : readDraft());
    } catch (error) {
        showToast(error.message);
    }
}

let shareBack;
export function returnFromShare() {
    openModal(shareBack);
}

export function openShareModal(selected) {
    try {
        shareBack = selected ? 'modal-library' : 'modal-teacher';
        const pack = selected ?? readDraft();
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
