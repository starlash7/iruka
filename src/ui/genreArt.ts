/** Genre faces: a character from one of our own works that carries the tag, so the picture never promises another genre. */
export const genreArt: Record<string, string> = {
  미스터리: 'clockwork-detective/clara',
  판타지: 'academy-last-seat/rin',
  로맨스: 'vampire-florist/lucien',
  일상: 'vampire-florist/dahee',
  액션: 'last-train-dungeon/seha',
  코미디: 'demon-king-parttime/zeal',
  로판: 'villainess-tea/ian',
  성장: 'royal-chef/elise',
  스릴러: 'zombie-apartment/hayun',
  청춘: 'summer-island-letter/haeun',
  학원: 'school-ghost-club/yeon',
  현대판타지: 'demon-king-parttime/lena',
  힐링: 'rewind-photo-studio/cat',
  무협: 'wuxia-tea-house/baek',
  SF: 'star-ship-cadet/aria',
  호러: 'school-ghost-club/hana',
  스포츠: 'basketball-last-summer/taeho',
  모험: 'pirate-apprentice/marin',
  요리: 'royal-chef/gustav',
  회귀: 'regressor-swordmaster/ria',
  시대극: 'gyeongseong-detective/mira',
  궁중: 'moonless-palace/yunseo',
  게임판타지: 'tower-contractor/ryu',
  설화: 'gumiho-boarding/yeon',
  생존: 'zombie-apartment/dong',
};
export const genreArtUrl = (tag: string) =>
  Object.hasOwn(genreArt, tag)
    ? `/illustrations/genres/${genreArt[tag].replace('/', '-')}.webp`
    : null;
