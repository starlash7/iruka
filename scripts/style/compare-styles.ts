import { mkdir, writeFile } from 'node:fs/promises';
import { TestModelService } from '../../server/core/testAdapters.ts';
import { createModelCatalog } from '../../server/models/catalog.ts';
import { getStylePreset, stylePresetIds } from '../../server/models/stylePresets.ts';
import { compareStyles, loadSeedScenarios } from '../../server/models/styleComparison.ts';
import { getLocalModelRuntime } from '../../server/product/modelRuntime.ts';
import { storiesRoot } from '../seed/stories.ts';
// Local operator tool. --live makes paid provider calls through the explicit .context/model-runtime.ts catalog;
// without it, deterministic fixture output checks the report and prompt wiring at no cost.
const live = process.argv.includes('--live');
if (process.env.NODE_ENV === 'production' || process.env.VERCEL) throw new Error('Local-only tool');
const catalog = live
  ? await getLocalModelRuntime(process.env)
  : createModelCatalog(
      Object.fromEntries(
        stylePresetIds.map((id) => [
          id,
          {
            name: `테스트 응답 · ${id}`,
            model: new TestModelService([`(테스트 응답: ${id} 문체 자리)`], {
              inputTokens: 0,
              outputTokens: 0,
            }),
            policy: {
              maxContextTokens: 16000,
              maxOutputCharacters: 4000,
              reservedCredits: 1,
              actualCredits: () => 1,
              style: getStylePreset(id),
            },
          },
        ]),
      ),
    );
if (!catalog.model || !catalog.models || !('modelNames' in catalog) || !catalog.modelNames)
  throw new Error(
    '--live needs a multi-model catalog in .context/model-runtime.ts (see docs/LOCAL_SETUP.md)',
  );
const report = await compareStyles({
  scenarios: await loadSeedScenarios(storiesRoot),
  model: catalog.model,
  models: catalog.models,
  modelNames: catalog.modelNames,
});
await mkdir('.context/style-runs', { recursive: true });
const path = `.context/style-runs/${new Date().toISOString().replace(/[:.]/g, '-')}${live ? '' : '-fixture'}.md`;
await writeFile(path, report, { mode: 0o600 });
console.log(path);
