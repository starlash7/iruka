import type { ModelService } from '../core/interfaces.ts';
import { ApiError } from '../core/errors.ts';
import type { ChatPolicy } from '../chat/index.ts';
export interface ModelEntry {
  name: string;
  model: ModelService;
  policy: ChatPolicy;
}
export interface ModelCatalog {
  model: ModelService;
  models: Readonly<Record<string, ChatPolicy>>;
  modelNames: Readonly<Record<string, string>>;
}
/** One selectable model per id. A request for an unregistered id fails closed; there is no fallback model.
 * Requests without an id (summary jobs) use summaryModelId only when it is set. */
export function createModelCatalog(
  entries: Readonly<Record<string, ModelEntry>>,
  options: { summaryModelId?: string } = {},
): ModelCatalog {
  const adapters = new Map<string, ModelService>(),
    models: Record<string, ChatPolicy> = {},
    modelNames: Record<string, string> = {};
  for (const [id, entry] of Object.entries(entries ?? {})) {
    if (
      !id.trim() ||
      id.length > 50 ||
      typeof entry?.name !== 'string' ||
      !entry.name.trim() ||
      typeof entry.model?.stream !== 'function' ||
      !entry.policy ||
      (entry.policy.style !== undefined &&
        (typeof entry.policy.style !== 'string' || entry.policy.style.length > 4000))
    )
      throw new ApiError('SERVICE_UNAVAILABLE', '모델 설정을 확인해 주세요.');
    adapters.set(id, entry.model);
    models[id] = entry.policy;
    modelNames[id] = entry.name.trim();
  }
  if (
    !adapters.size ||
    (options.summaryModelId !== undefined && !adapters.has(options.summaryModelId))
  )
    throw new ApiError('SERVICE_UNAVAILABLE', '모델 설정을 확인해 주세요.');
  return {
    model: {
      async *stream(input) {
        const adapter = adapters.get(input.modelId ?? options.summaryModelId ?? '');
        if (!adapter) throw new ApiError('SERVICE_UNAVAILABLE', '선택한 모델을 준비 중이에요.');
        yield* adapter.stream(input);
      },
    },
    models: Object.freeze(models),
    modelNames: Object.freeze(modelNames),
  };
}
