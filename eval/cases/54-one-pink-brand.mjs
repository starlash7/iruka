import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8').catch(() => '');
const files = (...paths) =>
  execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z', '--', ...paths], {
    cwd: root,
    encoding: 'utf8',
  })
    .split('\0')
    .filter((name) => name && existsSync(new URL(name, root)));
const join = async (names) => (await Promise.all(names.map(read))).join('\n');
export default {
  title: '로고는 핑크 하나이고, 쓰지 않는 그림과 스타일이 남지 않는다',
  input: '탭 아이콘, 로고 파일, 화면 그림 폴더와 모든 CSS 클래스를 확인한다.',
  expected:
    '예전 파란 로고가 파일이나 숨은 화면으로 남지 않고, 화면이 부르지 않는 그림과 스타일은 지워져 있다.',
  criteria: {
    pinkIcon: '탭 아이콘 SVG에 파란색이 없고, SVG를 못 쓰는 곳을 위한 /favicon.ico도 있는가?',
    noTintedBlue: '파란 그림을 CSS 색조 필터로 핑크처럼 보이게 한 곳이 없는가?',
    noUnusedImages: '로고와 화면 그림 폴더의 파일을 모두 어딘가에서 쓰는가?',
    noUnusedStyles: 'CSS에 적힌 클래스를 모두 화면 코드에서 쓰는가?',
  },
  async run() {
    const code = await join([
        'index.html',
        ...files('src').filter((name) => /\.tsx?$/.test(name)),
        ...files('scripts').filter((name) => /\.mjs$/.test(name)),
      ]),
      sheets = files('src').filter(
        (name) => name.endsWith('.css') && !name.startsWith('src/themes/'),
      ),
      css = (await join(sheets)).replace(/\/\*[\s\S]*?\*\//g, ''),
      docs = await join(files('docs/gitbook').filter((name) => /\.(md|json)$/.test(name))),
      icon = await read('public/brand/iruka-logomark.svg'),
      colors = [...icon.matchAll(/#([\da-f]{2})([\da-f]{2})([\da-f]{2})\b/gi)].map((color) =>
        color.slice(1).map((part) => parseInt(part, 16)),
      );
    const images = files(
        'public/brand',
        ':(glob)public/*.png',
        'src/features/discover/assets',
      ).filter((name) => !(code + css).includes(name.split('/').at(-1))),
      docImages = files('docs/gitbook/images').filter(
        (name) => !docs.includes(name.split('/').at(-1)),
      );
    // A name built in code, such as `reader-rank--${n}`, counts by the part before the "${".
    const classes = new Set(
        [...css.replace(/url\([^)]*\)/g, '').matchAll(/\.([a-z][\w-]+)/gi)].map(([, name]) => name),
      ),
      built = [...code.matchAll(/([a-z][\w-]*-)\$\{/gi)].map(([, start]) => start),
      unused = [...classes].filter(
        (name) =>
          !new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(code) &&
          !built.some((start) => name.startsWith(start)),
      );
    if (process.env.EVAL_DETAIL) console.log({ images, docImages, unused });
    return {
      pinkIcon:
        colors.length > 0 &&
        colors.every(([red, , blue]) => red >= blue) &&
        files('public/favicon.ico').length === 1,
      noTintedBlue: !css.includes('hue-rotate'),
      noUnusedImages: images.length + docImages.length === 0,
      noUnusedStyles: unused.length === 0,
    };
  },
};
