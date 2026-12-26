import { readdir, readFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
export default {
  title: '누르기, 지우기, 알리기, 기다리기를 화면마다 따로 만들지 않는다',
  input: '화면 코드와 스타일을 모두 훑는다.',
  expected:
    '마우스를 올린 모양은 마우스가 있는 기기에만, 누른 모양은 src/ui/press.ts에만 있다. 지우기 전에는 Confirm으로 묻고, 결과는 Snackbar로 알리고, 기다릴 때는 Loading을 쓴다. 아이폰의 둥근 화면 아래도 비워 둔다.',
  criteria: {
    hoverNeedsMouse: '손가락으로 누른 뒤에도 남는 :hover 모양이 없는가?',
    onePress: '누른 모양을 src/ui/press.ts 하나로 만들고 앱이 켜질 때 붙이는가?',
    deletesAsk: '지우는 창이 모두 Confirm이고, 지우는 버튼이 빨간색(danger)인가?',
    resultsFloat: '저장·복사·삭제 결과를 화면 사이에 끼워 넣지 않고 Snackbar로 알리는가?',
    oneLoading: '불러오는 중을 글자만으로 보여 주는 화면이 없는가?',
    roundScreens: '아이폰의 홈 막대 자리를 실제로 받아 오는가(viewport-fit=cover)?',
  },
  async run() {
    const names = (await readdir(new URL('src/', root), { recursive: true })).filter((name) =>
        /\.(tsx?|css)$/.test(name),
      ),
      files = await Promise.all(
        names.map(async (name) => [name, await readFile(new URL(`src/${name}`, root), 'utf8')]),
      ),
      code = files.filter(([name]) => /\.tsx?$/.test(name)),
      read = (name) => files.find(([file]) => file === name)?.[1] ?? '';
    /** Selectors with :hover that no `@media (hover: hover)` holds. */
    const sticky = files
      .filter(([name]) => name.endsWith('.css') && !name.startsWith('themes/'))
      .flatMap(([name, text]) => {
        const open = [],
          found = [];
        let head = '';
        for (const letter of text.replace(/\/\*[\s\S]*?\*\//g, '')) {
          if (letter === '{') {
            if (head.includes(':hover') && !open.some((rule) => rule.includes('hover: hover')))
              found.push(`${name}: ${head.trim().replace(/\s+/g, ' ')}`);
            open.push(head);
            head = '';
          } else if (letter === '}') {
            open.pop();
            head = '';
          } else if (letter === ';') head = '';
          else head += letter;
        }
        return found;
      });
    const asks = code.flatMap(([, text]) => text.match(/<Confirm\b[\s\S]*?>\n/g) ?? []).join('\n'),
      deletes = [
        '초안 삭제',
        '댓글 삭제',
        '대화 삭제',
        '폴더 삭제',
        '메시지 삭제',
        '페르소나 삭제',
      ],
      unasked = deletes.filter((title) => !asks.includes(`'${title}'`)),
      said = [
        '저장했어요.',
        '삭제했어요.',
        '프로필을 저장했어요.',
        '이 기기에 저장했어요.',
        '링크 복사됨',
      ],
      silent = said.filter(
        (words) => !code.some(([, text]) => text.includes(`showSnackbar(t('${words}'`)),
      ),
      bare = code
        .filter(([, text]) =>
          /<p role="status">\s*\{t\('[^']*(불러오는|확인하는) 중…?'\)\}/.test(text),
        )
        .map(([name]) => name);
    if (process.env.EVAL_DETAIL)
      console.dir({ sticky, unasked, silent, bare }, { maxArrayLength: null });
    return {
      hoverNeedsMouse: sticky.length === 0,
      onePress:
        /basis|Math\.max\([^)]*\/ 4, 24\)/.test(read('ui/press.ts')) &&
        read('app-main.tsx').includes('answerPresses()') &&
        !files.some(
          ([name, text]) =>
            name.endsWith('.css') && /:active\b/.test(text) && !name.startsWith('themes/'),
        ),
      deletesAsk: unasked.length === 0 && /variant="danger"/.test(read('ui/Confirm.tsx')),
      resultsFloat: silent.length === 0,
      oneLoading: bare.length === 0,
      roundScreens: (await readFile(new URL('index.html', root), 'utf8')).includes(
        'viewport-fit=cover',
      ),
    };
  },
};
