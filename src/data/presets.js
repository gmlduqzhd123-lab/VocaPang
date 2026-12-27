import grade3 from './sets/g3.js';
import grade4 from './sets/g4.js';
import grade5 from './sets/g5.js';
import grade6 from './sets/g6.js';
import special from './sets/special.js';

export const GRADES = [3, 4, 5, 6];
const books = [grade3, grade4, grade5, grade6];
export const CATALOG = [...books, special].flatMap((units, i) =>
    units.map((p, index) => ({
        ...p, grade: GRADES[i] ?? null, unit: index + 1,
        category: p.category ?? '기본 단어장',
    })));

// 수업 링크는 화면용 메타데이터 없이 기존 단어장 형식으로 유지한다.
export const WORD_PRESETS = CATALOG.map(({ id, title, words }) => ({ id, title, words }));
export const presetById = id => WORD_PRESETS.find(p => p.id === id);
// 과거 편집기에서 저장한 단어장은 ID가 custom이어도 같은 제목과 철자 목록이면 인식한다.
export const setInfo = pack => CATALOG.find(p => (p.id === pack.id || p.title === pack.title)
    && p.words.length === pack.words?.length && p.words.every((word, i) => word.en === pack.words[i].en));
