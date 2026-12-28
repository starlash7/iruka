import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrandKitView } from './BrandKitView';
import { loadLanguage } from './shared/language';
import { surviveTranslation } from './shared/translatedPage';
import './brand-kit.css';
import './pretendard.css';
import './styles.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Iruka root element is missing');
}

surviveTranslation();

if (window.location.hash === '#brand-kit') {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <BrandKitView />
    </React.StrictMode>,
  );
} else {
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
}
