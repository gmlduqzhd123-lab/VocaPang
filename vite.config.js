import { defineConfig } from 'vite';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import { readFileSync } from 'node:fs';

const packages = ['@fontsource-variable/noto-sans-kr', '@fontsource/fredoka', '@fontsource/jua', 'tailwindcss'];

export default defineConfig({
    base: './',
    css: {
        postcss: {
            plugins: [tailwindcss({ content: ['./index.html', './src/**/*.js'] }), autoprefixer()],
        },
    },
    build: {
        rolldownOptions: {
            input: ['index.html', 'vocapang.html', 'vocapang_game.html'],
        },
    },
    plugins: [{
        name: 'asset-licenses',
        generateBundle() {
            for (const pkg of packages) {
                this.emitFile({
                    type: 'asset',
                    fileName: 'licenses/' + pkg.split('/').at(-1) + '.txt',
                    source: readFileSync('node_modules/' + pkg + '/LICENSE', 'utf8'),
                });
            }
        },
    }],
});
