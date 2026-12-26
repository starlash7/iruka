import { t } from '../../shared/language';
import { Search } from '../../ui/icons';
import { useReader } from './ReaderProvider';
export function HomeSearch() {
  const { navigate } = useReader();
  return (
    <form
      className="ui-input-box home-header-search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        const query = String(new FormData(event.currentTarget).get('q') ?? '').trim();
        navigate(`/search?${new URLSearchParams({ q: query })}`);
      }}
    >
      <label className="home-sr-only" htmlFor="home-search">
        {t('작품 검색')}
      </label>
      <input id="home-search" name="q" type="search" placeholder={t('작품 검색')} maxLength={200} />
      <button type="submit" aria-label={t('작품 검색')}>
        <Search size={20} aria-hidden="true" />
      </button>
    </form>
  );
}
