import { readdir, readFile } from 'node:fs/promises';

const root = new URL('../../src/', import.meta.url);
// The font file list and the theme that a tool generates are not written by hand.
const made = /pretendard\.css$|themes\/iruka\/iruka\.css$/;
export const sizes = [11, 12, 13, 14, 16, 18, 20, 24, 28, 32],
  weights = [400, 500, 600, 700],
  lines = [1, 1.3, 1.5, 1.7],
  corners = [0, 8, 12, 18, 22];
// Rank numbers and the balance are pictures made of digits, not text to read.
const display = /shelf-card-rank|credit-balance|brand-kit/;
export default {
  title: '글자와 모서리가 어느 화면에서나 한 가지 규칙을 따른다',
  input: '모든 화면의 CSS에서 글꼴, 굵기, 크기, 줄 간격, 자간, 글자색, 모서리를 모은다.',
  expected: '같은 역할은 같은 모양이다. 화면마다 조금씩 다른 값이 쌓여 어색해 보이지 않는다.',
  criteria: {
    oneFont: '글꼴이 Pretendard 하나이고, 지갑 주소처럼 글자 폭이 같아야 하는 곳만 고정폭인가?',
    fourWeights: '굵기가 400, 500, 600, 700뿐이고, 700은 20px 이상 제목에만 쓰는가?',
    smallTitles: '20px보다 작은 제목(h2)이 기본값 700을 물려받지 않고 굵기를 따로 낮추는가?',
    buttonWeight: '화면의 버튼 초기화(font:inherit)가 버튼 굵기 600을 지우지 않는가?',
    tenSizes:
      '글자 크기가 정한 열 가지 안에 있고 12.5px 같은 중간값이 없고, 크기를 적지 않은 작은 글씨(small)도 그 안의 값인가?',
    fourLineHeights: '줄 간격이 1, 1.3, 1.5, 1.7 안에 있는가?',
    oneSpacing: '인증 코드 칸 말고는 자간을 따로 주지 않는가?',
    fewTextColors: '직접 적은 글자색이 열두 가지를 넘지 않는가?',
    fiveCorners: '모서리가 0, 8, 12, 18, 22px과 알약, 원 모양뿐인가?',
  },
  async run() {
    const names = (await readdir(root, { recursive: true })).filter(
      (name) => name.endsWith('.css') && !made.test(name.replaceAll('\\', '/')),
    );
    const rules = [];
    for (const name of names) {
      const css = (await readFile(new URL(name, root), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
      for (const [, selector, body] of css.matchAll(/([^{};]*)\{([^{}]*)\}/g))
        rules.push({
          where: `${name} ${selector.trim().replace(/\s+/g, ' ')}`,
          read: (key) =>
            [...body.matchAll(new RegExp(`(?:^|[;\\s])${key}\\s*:\\s*([^;]+)`, 'g'))].map((item) =>
              item[1].replace('!important', '').trim(),
            ),
          body,
        });
    }
    const wrong = {};
    const all = (name, key, fits) => {
      wrong[name] = rules.flatMap((rule) =>
        rule
          .read(key)
          .filter((value) => !fits(value, rule))
          .map((value) => `${rule.where} → ${value}`),
      );
      return wrong[name].length === 0;
    };
    const pixels = (value) => [...value.matchAll(/([\d.]+)px/g)].map((item) => Number(item[1])),
      largest = (rule) => Math.max(0, ...rule.read('font-size').flatMap(pixels));
    // An h2 is 700 by default, so one drawn smaller has to say its own weight, or have a broader rule for the same heading say it.
    const headings = rules
      .filter((rule) => !rule.where.includes(':where(b,'))
      .flatMap((rule) =>
        rule.where
          .slice(rule.where.indexOf(' ') + 1)
          .split(/\s*,\s*/)
          .filter((selector) => /(^|[\s>+~])h2$/.test(selector))
          .map((selector) => ({
            selector,
            where: rule.where,
            size: largest(rule),
            weight: Number(rule.read('font-weight').at(-1) ?? 0),
          })),
      );
    wrong.smallTitles = headings
      .filter(
        (item) =>
          item.size > 0 &&
          item.size < 20 &&
          !headings.some(
            (other) =>
              other.weight > 0 &&
              other.weight < 700 &&
              (other.selector === item.selector || item.selector.endsWith(` ${other.selector}`)),
          ),
      )
      .map((item) => item.where);
    const small = rules.find((rule) => rule.where.endsWith(':where(small)'));
    const result = {
      oneFont:
        all('oneFont', 'font-family', (value) =>
          /^Pretendard|^ui-monospace|^var\(--font-body|^inherit$/.test(value),
        ) && !rules.some((rule) => /Avenir|Trebuchet/.test(rule.body)),
      fourWeights: all(
        'fourWeights',
        'font-weight',
        (value, rule) =>
          weights.includes(Number(value)) && (Number(value) < 700 || largest(rule) >= 20),
      ),
      smallTitles: wrong.smallTitles.length === 0,
      // ".reader button { font: inherit }" outranks a single ".ui-button", so the rule that carries the weight names it twice.
      buttonWeight: rules.some(
        (rule) =>
          rule.where.endsWith(' .ui-button.ui-button') && rule.read('font-weight').includes('600'),
      ),
      tenSizes:
        sizes.includes(small ? largest(small) : 0) &&
        all(
          'tenSizes',
          'font-size',
          (value, rule) =>
            display.test(rule.where) ||
            /^(0|inherit|var\(--chat-font-size, ?16px\))$/.test(value) ||
            value.startsWith('clamp(') ||
            sizes.includes(Number(/^([\d.]+)px$/.exec(value)?.[1])),
        ),
      fourLineHeights: all(
        'fourLineHeights',
        'line-height',
        (value) => value.startsWith('var(--chat-line-height') || lines.includes(Number(value)),
      ),
      oneSpacing: all('oneSpacing', 'letter-spacing', (value, rule) =>
        rule.where.includes('login-code'),
      ),
      fewTextColors:
        new Set(
          rules
            .flatMap((rule) => rule.read('color'))
            .filter((value) => /^#[\da-f]{3,6}$/i.test(value))
            .map((value) => value.toLowerCase()),
        ).size <= 12,
      fiveCorners: all(
        'fiveCorners',
        'border-radius',
        (value) =>
          /^(inherit|50%|999px|var\(--radius-(xl|lg|md|pill|element)\))$/.test(value) ||
          value
            .split(/\s+/)
            .every(
              (part) =>
                corners.includes(Number(/^([\d.]+)(px)?$/.exec(part)?.[1])) || part === '4px',
            ),
      ),
    };
    if (process.env.EVAL_DETAIL)
      for (const [name, list] of Object.entries(wrong))
        console.log(name, list.length, list.slice(0, 40).join('\n  '));
    return result;
  },
};
