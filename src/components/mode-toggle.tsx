import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/components/theme-context';
import { cn } from '@/lib/utils';

// Only the icon moves (rotate ±90°, scale 0.6→1, fade); the theme colors switch at once (motion.md, Navbar).
// Reduced motion keeps the fade only.
const iconClass =
  'absolute transition-[rotate,scale,opacity] duration-(--dur-base) ease-(--ease-out) motion-reduce:transition-opacity';
const hiddenIcon = 'scale-60 opacity-0 motion-reduce:rotate-0 motion-reduce:scale-100';

export function ModeToggle() {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const next = theme === 'light' ? 'dark' : 'light';

  return (
    <Button
      variant="secondary"
      size="icon"
      onClick={() => setTheme(next)}
      aria-label={t(`header.CTA.theme.${next}`)}
      className="relative size-11"
    >
      <Sun
        aria-hidden="true"
        className={cn(iconClass, theme === 'light' && `rotate-90 ${hiddenIcon}`)}
      />
      <Moon
        aria-hidden="true"
        className={cn(iconClass, theme === 'dark' && `-rotate-90 ${hiddenIcon}`)}
      />
    </Button>
  );
}
