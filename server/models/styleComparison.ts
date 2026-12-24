import { readdir, readFile } from 'node:fs/promises';
import type { ModelService } from '../core/interfaces.ts';
import type { ChatPolicy } from '../chat/index.ts';
import { assemblePrompt } from '../chat/engine/sceneBrief.ts';
import { findLore } from '../chat/engine/understand.ts';
import { generateOutput } from '../chat/generate.ts';
import type { PrivateWorkConfig, PublicWorkSnapshot } from '../../src/shared/contracts.ts';

export interface StyleScenario {
  title: string;
  mode: 'character' | 'story';
  openingId: string;
  content: string;
  config: Partial<PrivateWorkConfig>;
  snapshot: Partial<PublicWorkSnapshot>;
  systemPrompt: string;
}
/** Fixed scenes from the original seed works: each opening with its first two suggested replies. */
export async function loadSeedScenarios(
  root = new URL('../../seed/works/', import.meta.url),
): Promise<StyleScenario[]> {
  const scenarios: StyleScenario[] = [];
  for (const slug of (await readdir(root)).sort()) {
    const work = JSON.parse(await readFile(new URL(`${slug}/work.json`, root), 'utf8'));
    for (const opening of work.publicSnapshot.openings)
      for (const [index, reply] of opening.suggestedReplies.slice(0, 2).entries())
        scenarios.push({
          title: `${work.title} · ${opening.title} · 선택 ${index + 1}`,
          mode: work.mode,
          openingId: opening.id,
          content: reply,
          config: work.privateConfig,
          snapshot: work.publicSnapshot,
          systemPrompt: work.privateConfig.systemPrompt ?? '',
        });
  }
  return scenarios;
}
/** Runs every scenario on every catalog model with the same prompt assembly as chat. The report holds only
 * scenario titles, the user line and model output; private work settings are never written. */
export async function compareStyles({
  scenarios,
  model,
  models,
  modelNames,
  timeoutMs = 60000,
}: {
  scenarios: readonly StyleScenario[];
  model: ModelService;
  models: Readonly<Record<string, ChatPolicy>>;
  modelNames: Readonly<Record<string, string>>;
  timeoutMs?: number;
}): Promise<string> {
  const lines = [`# 문체 비교 — ${new Date().toISOString()}`, ''];
  for (const scenario of scenarios) {
    lines.push(`## ${scenario.title}`, '', `> 사용자: ${scenario.content}`, '');
    for (const [id, policy] of Object.entries(models)) {
      const prompt = assemblePrompt({
        mode: scenario.mode,
        config: scenario.config,
        snapshot: scenario.snapshot,
        openingId: scenario.openingId,
        persona: null,
        memories: [],
        lore: findLore(scenario.config, [], scenario.content),
        history: [],
        content: scenario.content,
        maxTokens: policy.maxContextTokens,
        style: policy.style,
      });
      try {
        const output = await generateOutput(
          model,
          prompt.messages,
          AbortSignal.timeout(timeoutMs),
          policy.maxOutputCharacters,
          id,
        );
        lines.push(
          `### ${modelNames[id] ?? id} (\`${id}\`) · 입력 ${output.usage.inputTokens} / 출력 ${output.usage.outputTokens} 토큰`,
          '',
          output.text.trim(),
          '',
        );
      } catch (error) {
        lines.push(
          `### ${modelNames[id] ?? id} (\`${id}\`)`,
          '',
          `생성 실패: ${error instanceof Error ? error.message : '알 수 없는 오류'}`,
          '',
        );
      }
    }
  }
  return lines.join('\n');
}
