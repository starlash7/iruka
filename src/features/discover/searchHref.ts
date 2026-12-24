export interface SearchFilters {
  query?: string;
  tag?: string;
  mode?: string;
  endings?: boolean;
}
/** Search page URL with only the filters that are set. */
export function getSearchHref({ query = '', tag = '', mode = '', endings = false }: SearchFilters) {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (tag) params.set('tag', tag);
  if (mode) params.set('mode', mode);
  if (endings) params.set('endings', '1');
  const search = params.toString();
  return search ? `/search?${search}` : '/search';
}
