// Draws src/ui/icons.tsx from Phosphor Icons (MIT). To add an icon: name it here, then
//   npm pack @phosphor-icons/core@2.1.1 && tar xzf phosphor-icons-core-2.1.1.tgz
//   node scripts/media/icons.mjs package/assets && npx prettier --write src/ui/icons.tsx
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const assets = process.argv[2];
if (!assets) throw new Error('Phosphor의 assets 폴더 경로를 넣어 주세요.');
/** Our name: Phosphor's name and the weights we use, the usual one first. Things to press are lines, things to read are filled. */
const icons = {
  ArrowRight: 'arrow-right bold',
  ArrowUpRight: 'arrow-up-right bold',
  Backpack: 'backpack fill',
  Bell: 'bell bold fill',
  BookOpen: 'book-open fill',
  Calendar: 'calendar-blank fill',
  Camera: 'camera fill',
  Chart: 'chart-bar fill',
  Chat: 'chat-circle-dots bold fill',
  ChatText: 'chat-circle-text fill',
  Check: 'check bold',
  ChevronDown: 'caret-down bold',
  ChevronLeft: 'caret-left bold',
  ChevronRight: 'caret-right bold',
  Clock: 'clock fill',
  Coffee: 'coffee fill',
  Coins: 'coins fill',
  Compass: 'compass bold fill',
  Copy: 'copy bold',
  Download: 'download-simple bold',
  Episodes: 'stack fill',
  ExternalLink: 'arrow-square-out bold',
  Finish: 'flag fill',
  Flower: 'flower fill',
  FolderPlus: 'folder-plus fill',
  Food: 'bowl-food fill',
  Fork: 'signpost fill',
  Gear: 'gear-six bold',
  Globe: 'globe-simple bold',
  Heart: 'heart bold fill',
  Hourglass: 'hourglass-medium fill',
  House: 'house bold fill',
  Lightbulb: 'lightbulb-filament bold fill',
  Link: 'link-simple bold',
  Lock: 'lock-simple fill',
  LogOut: 'sign-out bold',
  MapPin: 'map-pin fill',
  Mask: 'mask-happy fill duotone',
  Moon: 'moon-stars fill',
  Music: 'music-notes bold fill',
  Pen: 'pen-nib bold fill duotone',
  Pencil: 'pencil-simple bold',
  Plugs: 'plugs duotone',
  Plus: 'plus bold',
  Refresh: 'arrows-clockwise bold',
  Retry: 'arrow-counter-clockwise bold',
  Scroll: 'scroll fill',
  Search: 'magnifying-glass bold fill',
  Share: 'share-fat bold',
  Shield: 'shield fill',
  Sliders: 'sliders-horizontal bold',
  Smiley: 'smiley fill',
  Sparkle: 'sparkle fill',
  Speaker: 'speaker-high fill',
  Split: 'arrows-split bold',
  Stairs: 'stairs fill',
  Star: 'star fill',
  Stop: 'stop fill',
  Storefront: 'storefront fill',
  Sword: 'sword fill',
  Ticket: 'ticket fill',
  Trash: 'trash bold',
  TreasureMap: 'map-trifold fill',
  Trophy: 'trophy fill',
  User: 'user-circle bold fill duotone',
  Users: 'users-three fill',
  Verified: 'seal-check fill',
  Wallet: 'wallet fill',
  Weather: 'cloud-sun fill',
  X: 'x bold',
};
const shape = (name, weight) =>
  readFileSync(join(assets, weight, `${name}-${weight}.svg`), 'utf8').replace(
    /^[^]*?<svg[^>]*>|<\/svg>\s*$/g,
    '',
  );
const lines = Object.entries(icons).map(([ours, spec]) => {
  const [name, ...weights] = spec.split(' ');
  return `export const ${ours} = icon('${weights[0]}', { ${weights
    .map((weight) => {
      const drawn = shape(name, weight);
      return `${weight}: ${/\/>\s*</.test(drawn) ? `<>${drawn}</>` : drawn}`;
    })
    .join(', ')} });`;
});
const license = readFileSync(join(assets, '../LICENSE'), 'utf8')
  .trim()
  .split('\n')
  .slice(4)
  .join('\n * ')
  .replace(/ +$/gm, '');
writeFileSync(
  new URL('../../src/ui/icons.tsx', import.meta.url),
  `/*
 * Every icon of the app. Written by scripts/media/icons.mjs; change that file, not this one.
 * Shapes from Phosphor Icons, MIT License, Copyright (c) 2023 Phosphor Icons.
 * ${license}
 */
import type { ReactNode, SVGProps } from 'react';

/** \`weight\` picks another drawing of the same icon, such as the filled one for the open page. */
const icon =
  <Weight extends string>(usual: NoInfer<Weight>, shapes: Record<Weight, ReactNode>) =>
  ({
    size = 20,
    weight = usual,
    ...props
  }: { size?: number; weight?: Weight } & Omit<SVGProps<SVGSVGElement>, 'width' | 'height'>) => (
    <svg width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden={props['aria-label'] ? undefined : true} {...props}>
      {shapes[weight]}
    </svg>
  );
${lines.join('\n')}
`,
);
