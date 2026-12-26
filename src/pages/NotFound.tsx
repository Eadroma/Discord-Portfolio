import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const linkButton =
  'inline-flex min-h-11 items-center rounded-lg px-[18px] text-body font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

const NotFound: React.FC = () => {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3.5 px-4 py-16 text-center">
      {/* The SPA rewrite answers 200, so ask search engines to skip this page. React 19 hoists it into <head>. */}
      <meta name="robots" content="noindex" />
      <p className="font-mono text-sm text-muted-foreground">{t('notFound.label')}</p>
      <h1 className="text-3xl font-extrabold leading-tight sm:text-[2.5rem]">
        {t('notFound.title')}
      </h1>
      <p className="max-w-[48ch] text-body">{t('notFound.text')}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link
          to="/"
          className={`${linkButton} bg-primary text-primary-foreground hover:bg-primary-hover`}
        >
          {t('notFound.back')}
        </Link>
        <Link
          to="/contact"
          className={`${linkButton} bg-secondary text-secondary-foreground hover:bg-secondary/80`}
        >
          {t('notFound.message')}
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
