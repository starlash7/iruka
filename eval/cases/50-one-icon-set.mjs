import { readdir, readFile } from 'node:fs/promises';
import { getProductionModels } from '../../server/production/modelCatalog.ts';

const root = new URL('../../', import.meta.url);
export default {
  title: '아이콘은 한 벌이고, 모델은 만든 회사의 로고로 알아본다',
  input: '화면 코드를 모두 훑고, 운영에서 보여 주는 모델 목록에 로고를 붙인다.',
  expected:
    '아이콘은 src/ui/icons.tsx 하나에서만 가져온다. 색만 바꾼 옛 3D 아이콘은 없다. 모델마다 만든 회사의 로고가 붙고, 그 로고가 남의 것이라고 적혀 있다.',
  criteria: {
    oneSet: '다른 아이콘 묶음을 불러오거나 화면에서 직접 그리는 아이콘이 없는가?',
    noOldPictures: '옛 3D 아이콘 파일도, 그것을 쓰는 화면도 없는가?',
    nothingUnused: '아이콘 파일에 아무 화면도 쓰지 않는 아이콘이 없는가?',
    everyModelHasLogo:
      '운영 모델마다 회사에 맞는 로고가 있고, 모르는 모델에는 아무 로고나 붙지 않는가?',
    ownersNamed: '아이콘과 로고의 주인이 권리 문서에 적혀 있는가?',
  },
  async run() {
    const { modelMaker } = await import('../../src/features/chat/modelMaker.ts').catch(() => ({
        modelMaker: () => '',
      })),
      names = (await readdir(new URL('src/', root), { recursive: true })).filter((name) =>
        /\.tsx?$/.test(name),
      ),
      code = await Promise.all(
        names.map(async (name) => [name, await readFile(new URL(`src/${name}`, root), 'utf8')]),
      ),
      set = code.find(([name]) => name === 'ui/icons.tsx')?.[1] ?? '',
      screens = code.filter(([name]) => name !== 'ui/icons.tsx'),
      pictures = await readdir(new URL('public/assets/', root)).catch(() => []),
      license = await readFile(new URL('CONTENT-LICENSE.md', root), 'utf8');
    const { modelNames } = getProductionModels({}),
      makers = Object.entries(modelNames).map(([id, name]) => [
        name,
        modelMaker({ id, name }) ?? '',
      ]),
      // The pearl is ours, and Google's own mark has to be used for its sign-in button.
      drawn = screens.filter(
        ([name, text]) =>
          /<svg\b/.test(text) &&
          !['ui/PearlIcon.tsx', 'features/auth/LoginCard.tsx'].includes(name),
      ),
      borrowed = screens.filter(([, text]) => /from '(lucide-react|@phosphor-icons)/.test(text)),
      icons = [...set.matchAll(/^export const (\w+)/gm)].map(([, name]) => name),
      asked = new Set(
        screens.flatMap(([, text]) =>
          [...text.matchAll(/import \{([^}]*)\} from '[./]*(?:ui\/)?icons'/g)].flatMap(([, list]) =>
            list.split(',').map((name) => name.trim()),
          ),
        ),
      ),
      unused = icons.filter((name) => !asked.has(name));
    if (process.env.EVAL_DETAIL)
      console.dir({ makers, unused, drawn: drawn.map(([n]) => n), borrowed: borrowed.length });
    return {
      oneSet: icons.length > 20 && !borrowed.length && !drawn.length,
      noOldPictures:
        !pictures.some((name) => name.startsWith('iruka-icon-')) &&
        !screens.some(([, text]) => text.includes('iruka-icon-')),
      nothingUnused: icons.length > 0 && unused.length === 0,
      everyModelHasLogo:
        makers.length >= 5 &&
        makers.every(
          ([name, maker]) =>
            maker === (/Claude/.test(name) ? 'claude' : /GPT/.test(name) ? 'openai' : 'gemini'),
        ) &&
        modelMaker({ id: 'house-model', name: '우리 모델' }) === undefined,
      ownersNamed: ['src/ui/icons.tsx', 'src/ui/logos/'].every((path) => license.includes(path)),
    };
  },
};
