import { t, tagLabel } from '../../shared/language';
import { useState } from 'react';
import { useReader } from './ReaderProvider';
export function WorkTags({ tags }: { tags: string[] }) {
  const { href } = useReader();
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="reader-chips work-tags">
      {(expanded ? tags : tags.slice(0, 6)).map((tag) => (
        <a key={tag} href={href(`/tags/${encodeURIComponent(tag)}`)}>
          #{tagLabel(tag)}
        </a>
      ))}
      {tags.length > 6 && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? t('접기') : `+${tags.length - 6}`}
        </button>
      )}
    </div>
  );
}
