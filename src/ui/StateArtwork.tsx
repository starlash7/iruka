import { stateArt, type StateArt } from './stateArt';
export function StateArtwork({ kind = 'stories' }: { kind?: StateArt }) {
  const src = stateArt[kind],
    covers = src.startsWith('/illustrations/');
  return (
    <img
      className={`state-artwork ${covers ? '' : 'state-artwork--icon'}`}
      src={src}
      alt=""
      width={covers ? 240 : 120}
      height={covers ? 180 : 120}
      aria-hidden="true"
    />
  );
}
