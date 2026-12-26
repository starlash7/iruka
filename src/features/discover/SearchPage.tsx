import { t, tagLabel } from '../../shared/language';
import { useEffect, useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { Button } from '../../ui';
import type { RoutePageProps } from '../../routes/paths';
import { ReaderLayout } from './ReaderLayout';
import { useReader } from './ReaderProvider';
import { usePages } from './usePages';
import { CollectionHeading } from './CollectionHeading';
import { WorkPages } from './WorkPages';
import { getSearchHref, type SearchFilters } from './searchHref';
import { HomeMasthead } from './HomeMasthead';
import { useResource } from './useResource';
import './home-discovery.css';
export function SearchForm({
  initial = '',
  mode = '',
  tag = '',
  endings = false,
}: {
  initial?: string;
  mode?: string;
  tag?: string;
  endings?: boolean;
}) {
  const { navigate } = useReader();
  const [query, setQuery] = useState(initial);
  useEffect(() => setQuery(initial), [initial]);
  function submit(event: FormEvent) {
    event.preventDefault();
    navigate(getSearchHref({ query, mode, tag, endings }));
  }
  return (
    <form className="ui-input-box reader-search" onSubmit={submit} role="search">
      <Search size={20} aria-hidden="true" />
      <label className="home-sr-only" htmlFor="search-query">
        {t('작품 검색')}
      </label>
      <input
        id="search-query"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        maxLength={200}
        placeholder={t('작품 이름, 마음에 드는 이야기')}
      />
      <Button type="submit">{t('검색')}</Button>
    </form>
  );
}
export function SearchResults({ query = '', tag = '', mode = '', endings = false }: SearchFilters) {
  const { api, href } = useReader();
  const state = usePages(
    (offset) => api.listWorks({ query, tag, mode, offset, endings }),
    [api, query, tag, mode, endings],
    60,
    (work) => work.id,
  );
  const filters = { query, tag, mode, endings };
  return (
    <>
      <div className="discovery-filters">
        {tag && (
          <a
            className="discovery-filter-tag is-selected"
            href={href(getSearchHref({ ...filters, tag: '' }))}
            aria-label={t('{tag} 태그 해제', { tag: tagLabel(tag) })}
          >
            #{tagLabel(tag)} ×
          </a>
        )}
        <a
          className={`discovery-filter-tag${endings ? ' is-selected' : ''}`}
          aria-current={endings ? 'true' : undefined}
          href={href(getSearchHref({ ...filters, endings: !endings }))}
        >
          {endings ? t('결말이 있는 이야기 ×') : t('결말이 있는 이야기')}
        </a>
        <details className="discovery-type-filter" key={mode} open={!!mode}>
          <summary>
            {t('작품 유형')}
            {mode === 'story' ? t(' · 스토리') : mode === 'character' ? t(' · 캐릭터') : ''}
          </summary>
          <div className="reader-chips" aria-label={t('작품 유형')}>
            {[
              ['', t('전체')],
              ['story', t('스토리')],
              ['character', t('캐릭터')],
            ].map(([value, label]) => (
              <a
                key={value}
                className={mode === value ? 'is-selected' : ''}
                aria-current={mode === value ? 'true' : undefined}
                href={href(getSearchHref({ ...filters, mode: value }))}
              >
                {label}
              </a>
            ))}
          </div>
        </details>
      </div>
      <WorkPages
        state={state}
        artwork="search"
        empty={t('조건에 맞는 작품이 없어요. 다른 검색어나 태그로 찾아보세요.')}
      />
      {!state.loading &&
        !state.error &&
        !state.data?.length &&
        (query || tag || mode || endings) && (
          <a className="discovery-filter-tag" href={href('/search')}>
            {t('검색 조건 초기화')}
          </a>
        )}
    </>
  );
}
/** Lower key-art carousel at the top of 탐색 while browsing (hidden once a search or filter is applied). */
function SearchBanner() {
  const { api } = useReader();
  const works = useResource(() => api.listWorks({}), [api], 'works');
  if (works.loading)
    return (
      <div className="search-masthead">
        <HomeMasthead works={[]} loading />
      </div>
    );
  if (!works.data?.some((work) => work.publishedVersionId && work.coverUrl)) return null;
  return (
    <div className="search-masthead">
      <HomeMasthead works={works.data} />
    </div>
  );
}
export default function SearchPage(_props: RoutePageProps) {
  const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
  const query = params.get('q') ?? '',
    mode = params.get('mode') ?? '',
    tag = params.get('tag') ?? '',
    endings = params.get('endings') === '1';
  return (
    <ReaderLayout active="search">
      <div className="reader-content discovery-page">
        {!query && !tag && !mode && !endings && <SearchBanner />}
        <CollectionHeading
          title={t('어떤 이야기를 찾고 있나요?')}
          eyebrow="DISCOVER"
          description={t('제목과 태그로 마음에 드는 작품을 찾아보세요.')}
        />
        <SearchForm initial={query} mode={mode} tag={tag} endings={endings} />
        <SearchResults query={query} mode={mode} tag={tag} endings={endings} />
      </div>
    </ReaderLayout>
  );
}
