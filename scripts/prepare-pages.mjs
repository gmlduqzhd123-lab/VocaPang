// main 루트에서 게시할 때 브라우저가 직접 읽는 패키지 파일과 유틸리티 CSS.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import { tailwindInput, content } from './tailwind.mjs';

await mkdir('styles/fonts', { recursive: true });
await mkdir('src/vendor', { recursive: true });
await copyFile('node_modules/qrcode-generator/dist/qrcode.mjs', 'src/vendor/qrcode.js');

const fonts = {
    '@fontsource/bagel-fat-one': ['bagel-fat-one-korean-400-normal', 'bagel-fat-one-latin-400-normal'],
    '@fontsource/jua': ['jua-korean-400-normal', 'jua-latin-400-normal'],
    '@fontsource/fredoka': ['fredoka-latin-600-normal', 'fredoka-latin-700-normal'],
    '@fontsource-variable/noto-sans-kr': ['noto-sans-kr-korean-wght-normal', 'noto-sans-kr-latin-wght-normal'],
};
for (const [pkg, names] of Object.entries(fonts)) {
    for (const name of names) {
        await copyFile('node_modules/' + pkg + '/files/' + name + '.woff2', 'styles/fonts/' + name + '.woff2');
    }
}
for (const pkg of [...Object.keys(fonts), 'tailwindcss']) {
    const license = await readFile('node_modules/' + pkg + '/LICENSE', 'utf8');
    await writeFile('public/licenses/' + pkg.split('/').at(-1) + '.txt', license.replace(/[ \t]+$/gm, ''));
}
const result = await postcss([tailwindcss({ content }), autoprefixer()]).process(tailwindInput, { from: undefined });
await writeFile('styles/utilities.css', result.css.trimEnd() + '\n');
