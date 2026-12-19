import { languageColor } from '@/lib/languageColors';
import { cn } from '@/lib/utils';

interface LanguageDotProps {
  /** Language or technology name, looked up in languageColors.ts. */
  name: string;
  className?: string;
}

/** 10px language color dot. The ring keeps light colors (JavaScript yellow) visible on a white card; the name next to it carries the meaning. */
const LanguageDot: React.FC<LanguageDotProps> = ({ name, className }) => (
  <span
    aria-hidden="true"
    className={cn(
      'inline-block size-2.5 shrink-0 rounded-full ring-1 ring-muted-foreground ring-inset',
      className,
    )}
    style={{ backgroundColor: languageColor(name) }}
  />
);

export default LanguageDot;
