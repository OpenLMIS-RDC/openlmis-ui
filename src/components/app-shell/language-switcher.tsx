import { ChevronDownIcon, GlobeIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SUPPORTED_LANGUAGES } from '@/lib/config';

type LanguageSwitcherProps = {
  tone?: 'default' | 'sidebar';
  tooltipSide?: 'top' | 'inline-end';
  labelled?: boolean;
};

export function LanguageSwitcher({
  tone = 'default',
  tooltipSide = 'top',
  labelled = false,
}: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation();
  const label = t('sidebar.change-language');
  const current = SUPPORTED_LANGUAGES.find((lang) => lang.code === i18n.resolvedLanguage);

  const menu = (
    <DropdownMenuContent align="end">
      <DropdownMenuRadioGroup
        value={i18n.resolvedLanguage}
        onValueChange={(value) => i18n.changeLanguage(value)}
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <DropdownMenuRadioItem key={lang.code} value={lang.code}>
            {lang.name}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  );

  if (labelled) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button size="lg" variant="outline" />}>
          <GlobeIcon data-icon="inline-start" />
          <span className="sr-only">{label}: </span>
          {current?.name}
          <ChevronDownIcon data-icon="inline-end" />
        </DropdownMenuTrigger>
        {menu}
      </DropdownMenu>
    );
  }

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={<Button aria-label={label} size="icon-sm" tone={tone} variant="ghost" />}
            />
          }
        >
          <GlobeIcon />
        </TooltipTrigger>
        <TooltipContent side={tooltipSide}>{label}</TooltipContent>
      </Tooltip>
      {menu}
    </DropdownMenu>
  );
}
