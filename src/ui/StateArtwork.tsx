import { Mask, Pen, Plugs, User } from './icons';
import { PearlIcon } from './PearlIcon';
import { stateArt } from './stateArt';
const icons = {
  account: <User size={44} weight="duotone" />,
  persona: <Mask size={44} weight="duotone" />,
  pearls: <PearlIcon size={44} />,
  studio: <Pen size={44} weight="duotone" />,
  error: <Plugs size={44} />,
};
export type StateArt = keyof typeof stateArt | keyof typeof icons;
/** What an empty, signed-out or error screen shows: our own covers fanned, or one icon of the set. */
export function StateArtwork({ kind = 'stories' }: { kind?: StateArt }) {
  return kind in icons ? (
    <span className="state-icon">{icons[kind as keyof typeof icons]}</span>
  ) : (
    <img
      className="state-artwork"
      src={stateArt[kind as keyof typeof stateArt]}
      alt=""
      width={240}
      height={180}
      aria-hidden="true"
    />
  );
}
