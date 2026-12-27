import { state } from '../state.js';
import { CATALOG, GRADES, presetById, setInfo } from '../data/presets.js';
import { saveLibrary } from '../data/libraryStore.js';
import { gradeSets, gradeReview, searchSets, mixSets, rating, bossPack, bossReady, bossSets } from '../core/library.js';
import { boardSize } from '../core/boardEngine.js';
import { sound } from '../audio/soundEngine.js';
import { $, escapeText } from './dom.js';
import { showToast, packSummary } from './renderer.js';
import { openModal, closeAllModals, openTeacherModal, openShareModal, applyPack } from './modals.js';

let view, grade, category, selected, mixing, peek, bosses;
const chosen = new Set();
const categories = ['전체', ...new Set(CATALOG.filter(p => !p.grade).map(p => p.category))];
const counts = () => state.progress.words;

function button(text, action, pressed) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = text;
    if (pressed !== undefined) btn.setAttribute('aria-pressed', String(pressed));
    btn.addEventListener('click', () => {
        sound.playPop();
        action(btn);
    });
    return btn;
}

function showSelection() {
    const pack = selected;
    const n = chosen.size;
    const selectedId = setInfo(pack ?? {})?.id;
    $('library-selection').textContent = pack
        ? (mixing ? n + '세트 섞기' : packSummary(pack).label) + ' · ' + pack.words.length + '단어'
        : '섞을 세트를 2~12개 선택하세요 (' + n + '개 선택)';
    for (const id of ['peek', 'edit-set', 'library-share', 'library-apply']) $('btn-' + id).disabled = !pack;
    $('btn-multi').setAttribute('aria-pressed', String(mixing));
    $('btn-multi').textContent = mixing ? '섞기 취소 (' + n + ')' : '여러 세트 섞기';
    const preview = $('library-preview');
    preview.hidden = !peek || !pack;
    $('btn-peek').textContent = preview.hidden ? '단어 보기' : '접기';
    $('btn-peek').setAttribute('aria-expanded', String(!preview.hidden));
    preview.replaceChildren();
    if (!preview.hidden) {
        for (const w of pack.words) {
            const row = button('', () => sound.speakWord(w.en));
            const spelling = document.createElement('b');
            spelling.textContent = w.emoji + ' ' + w.en;
            row.append(spelling, w.ko);
            preview.append(row);
        }
        preview.scrollTop = 0;
    }
    for (const btn of document.querySelectorAll('.shelf-card')) {
        const id = btn.dataset.pack;
        const active = mixing ? chosen.has(id)
            : id === 'custom' ? pack?.id === id && pack.title === btn.title : selectedId === id;
        btn.setAttribute('aria-pressed', String(active));
    }
}

function choose(pack, expand = false) {
    if (mixing) {
        if (chosen.has(pack.id)) chosen.delete(pack.id);
        else if (chosen.size < 12) chosen.add(pack.id);
        else return showToast('한 번에 최대 12세트까지 섞을 수 있어요.');
        selected = chosen.size >= 2 ? mixSets([...chosen].map(presetById), Math.random) : null;
    } else {
        selected = pack;
        peek = expand;
    }
    showSelection();
}

function card(entry) {
    const wrap = document.createElement('div');
    const own = entry.id === 'custom';
    const pack = own ? entry : presetById(entry.id);
    const { count, stars } = rating(pack, counts());
    const favorite = state.library.favorites.includes(pack.id);
    const tag = own ? '내 단어장' : entry.grade ? entry.grade + '학년 · ' + entry.unit
        : entry.category === '긴 단어' ? '긴 단어 · ' + boardSize(entry.words) + '칸'
        : state.library.stamps.includes(pack.id) ? '🎉 행사 도장' : entry.category;
    const label = own ? pack.title : entry.label;
    const percent = Math.floor(100 * count / pack.words.length);
    wrap.className = 'shelf-item';
    const btn = button('', () => choose(pack));
    btn.className = 'shelf-card';
    btn.title = pack.title;
    btn.dataset.pack = pack.id;
    btn.setAttribute('aria-label', tag + ' ' + label + ', ' + count + '/' + pack.words.length + '단어, 수집률 ' + percent + '%, 별 ' + stars + '개');
    btn.innerHTML = '<span class="shelf-art" aria-hidden="true">' + escapeText(entry.icon ?? '📚') +
        '</span><small>' + tag + '</small><b>' + escapeText(label) +
        '</b><span class="shelf-rating"><span>' + '★'.repeat(stars) + '<i>' + '☆'.repeat(3 - stars) +
        '</i></span> ' + count + '/' + pack.words.length + '</span>';
    if (count) {
        const bar = document.createElement('span');
        bar.className = 'shelf-progress';
        bar.style.setProperty('--collected', percent + '%');
        bar.title = '수집률 ' + percent + '%';
        btn.append(bar);
    }
    wrap.append(btn);
    if (!own) {
        const pin = button(favorite ? '♥' : '♡', el => {
            const list = state.library.favorites;
            const liked = !list.includes(pack.id);
            state.library.favorites = liked ? [...list, pack.id] : list.filter(id => id !== pack.id);
            if (!saveLibrary(state.library)) showToast('즐겨찾기는 현재 화면에서만 유지돼요.');
            el.textContent = liked ? '♥' : '♡';
            el.setAttribute('aria-pressed', String(liked));
            if (view === 'favorites') renderBooks();
        }, favorite);
        pin.setAttribute('aria-label', label + ' 즐겨찾기');
        pin.className = 'shelf-pin';
        wrap.append(pin);
    }
    return wrap;
}

function renderBosses() {
    const box = $('boss-choices');
    box.hidden = !bosses || $('library-actions').hidden;
    $('btn-boss-list').setAttribute('aria-expanded', String(!box.hidden));
    if (box.hidden) return;
    box.innerHTML = '<b>세 세트씩 복습해요</b><p>단원마다 덜 맞힌 단어 4개씩! 직접 6번 맞히면 승리해요. 별이 없어도 도전할 수 있어요.</p>';
    for (const group of [1, 2, 3, 4]) {
        const ready = bossReady(grade, group, counts());
        const cleared = state.library.crowns.includes('boss-' + grade + '-' + group);
        const badge = cleared ? '👑 성공' : ready ? '⭐ 추천' : '도전';
        const btn = button((group * 3 - 2) + '~' + group * 3 + '단원 · ' + badge, () => {
            choose(bossPack(grade, group, Math.random, counts()), true);
        });
        btn.title = bossSets(grade, group).map(p => p.label).join(' · ');
        box.append(btn);
    }
}

function renderBooks() {
    const query = $('library-search').value.trim();
    const primary = view === 'grade';
    const filter = $('library-filters');
    filter.replaceChildren();
    const options = primary ? GRADES : view === 'special' ? categories : [];
    filter.hidden = !options.length || Boolean(query);
    for (const value of options) {
        const btn = button(primary ? value + '학년' : value, () => {
            if (primary) grade = value;
            else category = value;
            bosses = false;
            renderBooks();
            filter.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
        }, primary ? grade === value : category === value);
        btn.dataset.filter = value;
        filter.append(btn);
    }

    const recent = $('library-recent');
    recent.hidden = !primary || !state.library.recent.length || !!query || mixing;
    recent.textContent = '최근';
    for (const id of state.library.recent) {
        const p = presetById(id);
        recent.append(button(setInfo(p).label, () => choose(p, true)));
    }
    $('library-actions').hidden = !primary || mixing || !!query;
    $('btn-multi').hidden = view === 'mine';
    renderBosses();

    let books;
    if (view === 'mine') books = state.library.mine;
    else if (view === 'favorites') books = CATALOG.filter(p => state.library.favorites.includes(p.id));
    else if (query) books = CATALOG;
    else if (primary) books = gradeSets(grade);
    else books = CATALOG.filter(p => !p.grade && (category === '전체' || category === p.category));
    const list = searchSets(books, query);
    const box = $('teacher-presets');
    box.replaceChildren(...list.map(card));
    const caption = $('library-caption');
    const name = query ? '검색 결과' : primary ? grade + '학년' : view === 'special' ? '특별 도전' :
        view === 'mine' ? '저장한 단어장' : '즐겨찾기';
    caption.textContent = name + ' · ' + list.length + '세트';
    if (view === 'mine') {
        caption.append(button('＋ 새로 만들기', () => openTeacherModal(null)));
    } else {
        const note = document.createElement('span');
        note.textContent = mixing ? '세트별로 골고루 12단어' : '4 · 8 · 12단어 수집 시 별 하나씩';
        caption.append(note);
    }
    if (!list.length) {
        const empty = document.createElement('p');
        empty.textContent = query ? '일치하는 단어장이 없어요.' : view === 'favorites'
            ? '단어장 옆 ♡를 눌러 자주 쓰는 세트를 모아 보세요.'
            : '새로 만든 단어장을 적용하면 여기에 저장돼요.';
        box.append(empty);
    }
    showSelection();
}

function refresh() {
    document.querySelectorAll('#library-tabs button').forEach(btn =>
        btn.setAttribute('aria-pressed', String(btn.dataset.view === view)));
    $('library-search').value = '';
    $('library-search').placeholder = view === 'mine' || view === 'favorites'
        ? '목록에서 검색' : '전체 60세트 검색 · 영어, 뜻, 주제';
    bosses = false;
    renderBooks();
    document.querySelector('.shelf-scroll').scrollTop = 0;
}

export function openLibrary() {
    const current = state.currentPack;
    const entry = setInfo(current);
    selected = current;
    grade = entry?.grade ?? Number(/^(?:weak|boss|random)-([3-6])/.exec(current.id)?.[1] ?? 3);
    category = '전체';
    view = entry && !entry.grade ? 'special' : 'grade';
    mixing = peek = false;
    chosen.clear();
    refresh();
    openModal('modal-library');
}

export function bindLibrary() {
    $('btn-close-library').addEventListener('click', closeAllModals);
    $('btn-edit-back').addEventListener('click', () => openModal('modal-library'));
    $('library-tabs').addEventListener('click', event => {
        const next = event.target.dataset.view;
        if (!next) return;
        view = next;
        if (view === 'mine' && mixing) {
            chosen.clear();
            mixing = false;
            selected = state.currentPack;
        }
        peek = false;
        refresh();
    });
    $('library-search').addEventListener('input', renderBooks);
    $('btn-multi').addEventListener('click', () => {
        chosen.clear();
        mixing = !mixing;
        bosses = peek = false;
        selected = mixing ? null : state.currentPack;
        renderBooks();
    });
    $('btn-peek').addEventListener('click', () => {
        peek = !peek;
        showSelection();
    });
    for (const id of ['weak', 'random-grade']) {
        $('btn-' + id).addEventListener('click', () => {
            choose(gradeReview(grade, counts(), id === 'weak', Math.random), true);
            if (id === 'weak') showToast('직접 맞힌 횟수가 적은 단어부터 골랐어요.');
        });
    }
    $('btn-boss-list').addEventListener('click', () => {
        bosses = !bosses;
        renderBosses();
    });
    $('btn-edit-set').addEventListener('click', () => openTeacherModal(selected));
    $('btn-library-apply').addEventListener('click', () => applyPack(selected));
    $('btn-library-share').addEventListener('click', () => openShareModal(selected));
}
