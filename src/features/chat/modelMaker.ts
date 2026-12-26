/** Who made a model, told from its id or name; undefined for one we do not know. */
export function modelMaker({ id, name }: { id: string; name: string }) {
  const said = `${id} ${name}`.toLowerCase();
  return (
    (['claude', 'gemini'] as const).find((maker) => said.includes(maker)) ??
    (/\bgpt\b/.test(said) ? ('openai' as const) : undefined)
  );
}
