export const $ = (id) => document.getElementById(id);

// 단어장과 링크에서 받은 문자열은 HTML 텍스트 위치에만 사용한다.
export function escapeText(value) {
    return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
