import { t } from '../../shared/language';
import type { SelectOption } from '../../ui';
import type { ModelOption } from '../discover/readerApi';
import { ModelLogo } from './ModelLogo';
/** The models as choices: each with its maker's logo and its price, or that it cannot be used yet. */
export const modelChoices = (models?: readonly ModelOption[] | null): SelectOption[] =>
  (models ?? []).map((item) => ({
    value: item.id,
    label: item.name,
    icon: <ModelLogo model={item} />,
    note: !item.available
      ? t('준비 중')
      : item.credits !== null
        ? t('{credits}펄', { credits: item.credits })
        : undefined,
    disabled: !item.available,
  }));
