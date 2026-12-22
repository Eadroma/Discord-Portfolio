import { languageColor } from '@/lib/languageColors';
import { cn } from '@/lib/utils';

interface LanguageDotProps {
  /** Language or technology name, looked up in languageColors.ts. */
  name: string;
  className?: string;
}

/** 10px language color dot, decorative: always render the language name next to it, which carries the meaning (#31). The ring only softens light colors on a white card. */
const LanguageDot: React.FC<LanguageDotProps> = ({ name, className }) => (
  <span
    aria-hidden="true"
    className={cn(
      'inline-block size-2.5 shrink-0 rounded-full ring-1 ring-foreground/20 ring-inset',
      className,
    )}
    style={{ backgroundColor: languageColor(name) }}
  />
);

export default LanguageDot;
