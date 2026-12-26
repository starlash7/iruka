import { readdir, readFile } from 'node:fs/promises';

const root = new URL('../../src/', import.meta.url);
// The font file list, the theme a tool generates and the brand page are not drawn from the palette.
const apart = /pretendard\.css$|themes\/iruka\/iruka\.css$|brand-kit\.css$/;
const full = (hex) => {
  const digits = hex.slice(1).toLowerCase(),
    long = digits.length < 5 ? [...digits].map((digit) => digit + digit).join('') : digits;
  return { base: `#${long.slice(0, 6)}`, clear: long.length === 8 && long.slice(6) !== 'ff' };
};
export default {
  title: '같은 역할은 어느 화면에서나 같은 색과 같은 버튼이다',
  input: '모든 화면의 CSS에서 색, 색 이름, 버튼 크기 규칙을 모은다.',
  expected:
    '색은 styles.css의 색표에서만 정하고 화면은 역할 이름으로 부른다. 버튼의 높이와 글자 크기는 정해 둔 세 단계뿐이다.',
  criteria: {
    colorsLiveInOnePlace: '색표 밖에서 색 코드를 직접 적은 곳이 없는가?',
    shadesComeFromThePalette: '그림자와 막의 반투명 색도 색표의 색(또는 검정)에서 나왔는가?',
    smallPalette: '색표가 스무 가지를 넘지 않고, 같은 색에 이름이 둘 붙지 않았는가?',
    everyNameExists: '화면이 부르는 색 이름이 모두 정해져 있는가?',
    threeButtonSizes: '버튼 크기를 세 단계 이름으로만 정하고, 화면마다 따로 고치지 않는가?',
  },
  async run() {
    const files = (await readdir(root, { recursive: true }))
      .map((name) => name.replaceAll('\\', '/'))
      .filter((name) => name.endsWith('.css') && !apart.test(name));
    const sheets = await Promise.all(
      files.map(async (name) => ({
        name,
        css: (await readFile(new URL(name, root), 'utf8'))
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/url\([^)]*\)/g, ''),
      })),
    );
    const main = sheets.find((sheet) => sheet.name === 'styles.css').css,
      table = /:root\s*\{([^}]*)\}/.exec(main)[1],
      palette = [...table.matchAll(/--([\w-]+):\s*(#[\da-f]{3,8})\s*;/gi)].map(([, name, hex]) => ({
        name,
        base: full(hex).base,
      })),
      known = new Set([...palette.map((color) => color.base), '#000000', '#ffffff']);
    const loose = [],
      foreign = [],
      missing = [],
      resized = [];
    // A name can also be set by a component (the height of the phone screen) or by the generated theme.
    const others = (await readdir(root, { recursive: true })).filter((name) =>
        /\.tsx?$|iruka\.css$/.test(name),
      ),
      sources = await Promise.all(others.map((name) => readFile(new URL(name, root), 'utf8'))),
      named = new Set(
        [
          ...sheets.flatMap(({ css }) => [...css.matchAll(/(--[\w-]+)\s*:/g)]),
          ...sources.flatMap((text) => [...text.matchAll(/(--[\w-]+)(?:['"]\s*[:,\]]|\s*:)/g)]),
        ].map((item) => item[1]),
      );
    for (const { name, css } of sheets) {
      const rest = name === 'styles.css' ? css.replace(table, '') : css;
      for (const [hex] of rest.matchAll(/#[\da-f]{3,8}\b/gi)) {
        const color = full(hex);
        if (!color.clear) loose.push(`${name} ${hex}`);
        else if (!known.has(color.base)) foreign.push(`${name} ${hex}`);
      }
      for (const [text] of rest.matchAll(/\brgba?\([^)]*\)/g)) foreign.push(`${name} ${text}`);
      for (const [, variable] of css.matchAll(/var\((--[\w-]+)\s*[,)]/g))
        if (!named.has(variable)) missing.push(`${name} ${variable}`);
      for (const [, selector, body] of css.matchAll(/([^{};]*)\{([^{}]*)\}/g))
        if (
          name !== 'styles.css' &&
          /\.ui-button(--(primary|secondary|ghost|lg|sm))?(:[\w-]+(\([^)]*\))?)*\s*(,|$)/.test(
            selector.trim(),
          ) &&
          /(^|[;\s])(font-size|min-height|height|border-radius)\s*:/.test(body)
        )
          resized.push(`${name} ${selector.trim().replace(/\s+/g, ' ')}`);
    }
    if (process.env.EVAL_DETAIL) console.log({ loose, foreign, missing, resized, palette });
    return {
      colorsLiveInOnePlace: loose.length === 0,
      shadesComeFromThePalette: foreign.length === 0,
      smallPalette:
        palette.length > 10 &&
        palette.length <= 20 &&
        new Set(palette.map((color) => color.base)).size === palette.length,
      everyNameExists: missing.length === 0,
      threeButtonSizes:
        resized.length === 0 &&
        ['', '--lg', '--sm'].every((size) => main.includes(`.ui-button${size} {`)),
    };
  },
};
