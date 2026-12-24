import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrandKitView } from './BrandKitView';
import { loadLanguage } from './shared/language';
import './brand-kit.css';
import './pretendard.css';
import './styles.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Iruka root element is missing');
}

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
    });
}
