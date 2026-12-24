import { buildHomeShelves } from '../../src/features/discover/buildHomeShelves.ts';
import { createRequestGuard } from '../../server/security/requestGuard.ts';
export default {
  title: '홈의 줄마다 다른 작품이 보이고, 빨리 둘러봐도 막히지 않는다',
  input: '시드 작품 전체로 홈을 열고, 같은 와이파이의 두 사람이 1분 동안 작품 화면을 10번씩 연다.',
  expected:
    '장르 줄마다 앞에 보이는 작품이 다르다. 거의 모든 작품에 붙은 태그는 줄이 되지 않는다. 두 사람 모두 요청이 거절되지 않지만, 쓰기 요청의 한도는 그대로다.',
  criteria: {
    shelvesDiffer: '"새로 공개된" 줄과 장르 줄들의 맨 앞 세 작품 구성이 서로 다른가?',
    tagsMeanSomething: '작품 대부분에 붙은 태그가 줄로 나오지 않는가?',
    genresRemain: '장르 줄이 세 개 있는가?',
    sharedNetworkWorks: '같은 주소의 두 사람이 작품 화면을 동시에, 1분에 10번씩 열어도 되는가?',
    writesStayLimited: '1분에 30번을 넘는 쓰기 요청은 여전히 막히는가?',
  },
  async run(world) {
    // Seeds share one creation time, so their order is random; a fixed order keeps this answer the same every run.
    const works = (await world.reader('case-14').api.listWorks()).sort((a, b) =>
        a.title.localeCompare(b.title, 'ko'),
      ),
      shelves = buildHomeShelves({ works, only: [], ranking: [] });
    const tagged = shelves.filter((shelf) => shelf.tag),
      fronts = shelves.map((shelf) =>
        shelf.works
          .slice(0, 3)
          .map((work) => work.id)
          .join(),
      );
    const clock = 0,
      guard = createRequestGuard({}, () => clock);
    let refused = 0;
    for (let view = 0; view < 10; view++) {
      // One work page asks for nine things at once; two people open it together.
      const calls = Array.from({ length: 18 }, () => guard.acquire('client:shared', 'GET'));
      refused += calls.filter((call) => !call.allowed).length;
      for (const call of calls) if (call.allowed) call.release();
    }
    const writer = createRequestGuard({}, () => clock);
    let writes = 0;
    for (let i = 0; i < 40; i++) {
      const call = writer.acquire('client:writer', 'POST');
      if (call.allowed) {
        writes++;
        call.release();
      }
    }
    return {
      shelvesDiffer: new Set(fronts).size === fronts.length,
      tagsMeanSomething: tagged.every(
        (shelf) =>
          works.filter((work) => work.tags.includes(shelf.tag)).length <= works.length * 0.8,
      ),
      genresRemain: tagged.length === 3,
      sharedNetworkWorks: refused === 0,
      writesStayLimited: writes === 30,
    };
  },
};
