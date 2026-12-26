import { readdir, readFile } from 'node:fs/promises';

const root = new URL('../../src/', import.meta.url);
export default {
  title: '고르는 창과 확인 창은 브라우저 기본 모양이 아니라 우리 것이다',
  input: '화면 코드와 스타일을 모두 훑는다.',
  expected:
    '목록에서 고르는 것은 src/ui/Select.tsx, 되묻는 것은 Modal 하나로만 만든다. 체크 표시, 미끄럼 막대, 숫자칸도 우리 모양이고 그 모양은 src/styles.css에만 있다.',
  criteria: {
    noBrowserPicker: '브라우저가 그리는 선택 목록이나 날짜·색 선택창을 쓰는 화면이 없는가?',
    noBrowserDialog: '브라우저가 띄우는 확인·알림·입력 창을 쓰는 화면이 없는가?',
    onePicker: '펼쳐지는 목록을 만드는 파일이 src/ui/Select.tsx 하나인가?',
    ownControls: '체크 표시, 미끄럼 막대, 숫자칸의 모양을 src/styles.css에서 직접 정했는가?',
    lookLivesInOnePlace: '화면별 스타일이 체크 표시나 미끄럼 막대를 따로 칠하지 않는가?',
  },
  async run() {
    const names = (await readdir(root, { recursive: true })).filter((name) =>
        /\.(tsx?|css)$/.test(name),
      ),
      files = await Promise.all(
        names.map(async (name) => [name, await readFile(new URL(name, root), 'utf8')]),
      ),
      code = files.filter(([name]) => /\.tsx?$/.test(name)),
      sheets = files.filter(([name]) => name.endsWith('.css') && !name.startsWith('themes/')),
      main = files.find(([name]) => name === 'styles.css')[1],
      using = (list, pattern) =>
        list
          // A rule that leaves these controls out names them too.
          .filter(([, text]) => pattern.test(text.replace(/:not\([^)]*\)/g, '')))
          .map(([name]) => name);
    const pickers = using(
        code,
        /<(select|datalist)\b|type="(date|time|datetime-local|month|week|color)"/,
      ),
      dialogs = using(code, /window\.(confirm|alert|prompt)\(|(?<![\w.$])(alert|prompt)\(/),
      lists = using(code, /role="(listbox|combobox)"/),
      repainted = using(
        sheets.filter(([name]) => name !== 'styles.css'),
        /accent-color|type=['"]?(checkbox|range|number)['"]?\]\s*[{,]|\.studio-check input/,
      );
    if (process.env.EVAL_DETAIL) console.dir({ pickers, dialogs, lists, repainted });
    return {
      noBrowserPicker: pickers.length === 0,
      noBrowserDialog: dialogs.length === 0,
      onePicker: lists.join() === 'ui/Select.tsx',
      ownControls: [
        /\[type='checkbox'\][^{}]*\{[^}]*appearance: none/,
        /\[type='range'\][^{}]*\{[^}]*appearance: none/,
        /::-webkit-slider-thumb/,
        /::-moz-range-thumb/,
        /::-webkit-inner-spin-button/,
      ].every((look) => look.test(main)),
      lookLivesInOnePlace: repainted.length === 0,
    };
  },
};
