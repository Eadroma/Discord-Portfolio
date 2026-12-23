import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export type PublishState = 'clean' | 'dirty' | 'errors' | 'conflict';

interface PublishBarProps {
  state: PublishState;
  /** The draft differs from the published profile. */
  dirty: boolean;
  message: string;
  onMessage: (message: string) => void;
  publishing: boolean;
  /** Local errors or a conflict: publishing cannot succeed until they are dealt with. */
  blocked: boolean;
  onPublish: () => void;
}

const TITLES: Record<PublishState, string> = {
  clean: 'admin.clean',
  dirty: 'admin.dirty',
  errors: 'admin.fixErrors',
  conflict: 'admin.blocked',
};

/**
 * Stays at the bottom of the screen while scrolling through the long form. Its height goes to
 * --admin-bar-height, which keeps the toasts (App's ThemedToaster) and the page end above it.
 */
const PublishBar: React.FC<PublishBarProps> = ({
  state,
  dirty,
  message,
  onMessage,
  publishing,
  blocked,
  onPublish,
}) => {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    const root = document.documentElement;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      root.style.setProperty('--admin-bar-height', `${String(el.offsetHeight)}px`);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--admin-bar-height');
    };
  }, []);

  return (
    <div ref={ref} className="fixed inset-x-0 bottom-0 z-40 border-t bg-popover px-4 py-3 md:px-10">
      <form
        className="flex flex-wrap items-center gap-x-4 gap-y-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!blocked) onPublish();
        }}
      >
        <p className="flex-none text-body font-bold" aria-live="polite">
          {t(TITLES[state])}
        </p>
        <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-0.5">
          <label htmlFor="commit-message" className="text-sm text-muted-foreground">
            {t('admin.message.label')}
          </label>
          <Input
            id="commit-message"
            value={message}
            onChange={(e) => {
              onMessage(e.target.value);
            }}
            placeholder={t('admin.message.placeholder')}
            maxLength={64}
            className="h-11 bg-background text-base"
          />
        </div>
        <Button
          type="submit"
          disabled={!dirty || publishing}
          aria-disabled={blocked || undefined}
          className="h-11 self-end bg-primary px-5 font-bold text-primary-foreground hover:bg-primary-hover"
        >
          <Send aria-hidden="true" />
          {publishing ? t('admin.actions.publishing') : t('admin.actions.publish')}
        </Button>
      </form>
    </div>
  );
};

export default PublishBar;
