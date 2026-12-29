import { loadLanguage } from './shared/language';
import { surviveTranslation } from './shared/translatedPage';
import './pretendard.css';
import './styles.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Iruka root element is missing');
}

surviveTranslation();

// The language comes first: some screens read their labels once, when they load.
void loadLanguage()
  .then(() => import('./app-main'))
  .then(({ renderApplication }) => {
    renderApplication(root);
  })
  // The rest of the app did not arrive. index.html already holds what to say.
  .catch((error) => {
    root.dataset.failed = '';
    throw error;
  });
