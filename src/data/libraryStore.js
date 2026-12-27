import { CATALOG, presetById } from './presets.js';
import { validatePack } from './shareCodec.js';
import { bossGroup } from '../core/library.js';

const KEY = 'vocapang_library_v1';

export function loadLibrary(storage) {
    const shelf = { favorites: [], recent: [], mine: [], crowns: [], stamps: [] };
    try {
        const stored = JSON.parse((storage ?? globalThis.localStorage).getItem(KEY));
        const ids = (key, allowed) => Array.isArray(stored?.[key])
            ? [...new Set(stored[key].filter(id => typeof id === 'string' && allowed(id)))] : [];
        shelf.favorites = ids('favorites', presetById);
        shelf.recent = ids('recent', presetById).slice(0, 3);
        shelf.crowns = ids('crowns', bossGroup);
        shelf.stamps = ids('stamps', id => CATALOG.some(p => p.id === id && p.category === '계절 행사'));
        if (Array.isArray(stored?.mine)) {
            for (const item of stored.mine) {
                try {
                    const pack = validatePack(item);
                    if (pack.id === 'custom') shelf.mine.push(pack);
                } catch { /* 손상된 단어장 한 권만 건너뛴다. */ }
            }
        }
    } catch { /* 저장 차단 시 이번 수업 동안 메모리에서 사용한다. */ }
    return shelf;
}

export function saveLibrary(shelf, storage) {
    try {
        (storage ?? globalThis.localStorage).setItem(KEY, JSON.stringify(shelf));
        return true;
    } catch { return false; }
}

export function rememberPack(shelf, pack) {
    if (pack.id === 'custom') {
        shelf.mine = [pack, ...shelf.mine.filter(p => p.title !== pack.title)];
    } else if (presetById(pack.id)) {
        shelf.recent = [pack.id, ...shelf.recent.filter(id => id !== pack.id)].slice(0, 3);
    }
}
