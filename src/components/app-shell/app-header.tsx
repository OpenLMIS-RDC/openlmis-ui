import { UserRoundIcon } from 'lucide-react';
import { memo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CommandPalette } from '@/components/app-shell/command-palette';
import { CustomTrigger } from '@/components/app-shell/custom-trigger';
import { Logo } from '@/components/app-shell/logo';
import { NavUser } from '@/components/app-shell/nav-user';
import { OfflineDot, StatusAnnouncer } from '@/components/app-shell/sidebar-notices';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useAppConfigurationStore } from '@/lib/app-configuration';
import { useOnline } from '@/lib/online';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';
import { cn } from '@/lib/utils';

export const AppHeader = memo(function AppHeader({ actions }: { actions?: ReactNode }) {
  const { t } = useTranslation();
  const online = useOnline();
  const name = useAppConfigurationStore((state) => state.configuration.appName);
  const hasCustomLogo = useAppConfigurationStore((state) => !!state.configuration.logo);

  return (
    <header className="@container sticky top-0 z-50 flex h-(--app-header-height) w-full shrink-0 items-center gap-3 border-b bg-background px-2 md:px-4">
      <span className="relative inline-flex empty:hidden">
        <CustomTrigger place="navbar" />
        <OfflineDot />
      </span>
      <StatusAnnouncer />
      <div className={cn('flex min-w-0 items-center gap-2 @3xl:gap-3', !name && 'shrink-0')}>
        {hasCustomLogo ? (
          <Logo className="h-7 max-w-28 object-contain @3xl:max-w-44" />
        ) : (
          <img
            alt=""
            className="h-5 w-auto shrink-0 rounded-sm bg-rdc-paper @xs:h-6 @3xl:h-10"
            height={251}
            src={`${import.meta.env.BASE_URL}rdc/logo-header-3.png`}
            width={1080}
          />
        )}
        {name ? (
          <span className="truncate text-sm font-semibold" title={name}>
            {name}
          </span>
        ) : (
          <>
            <bdi
              className="shrink-0 font-rdc-wordmark text-xl leading-none font-bold text-rdc-blue italic @3xl:text-4xl"
              lang="en"
            >
              LOGIMEV
            </bdi>
            <span
              className="sr-only max-w-80 rounded-sm px-1 text-xs leading-tight font-medium data-[offline=true]:bg-rdc-ink data-[offline=true]:text-rdc-paper @5xl:not-sr-only"
              data-offline={!online}
            >
              {t('rdc.brand-caption')}
            </span>
          </>
        )}
      </div>
      <CommandPalette />
      <div className="ms-auto flex items-center gap-1.5">
        {actions}
        <NavUser
          trigger={
            <button
              aria-label={t('nav-user.account-menu')}
              data-tour={TOUR_ANCHORS.shellAccount}
              className="cursor-pointer rounded-full outline-none focus-visible:ring-1 focus-visible:ring-ring/50"
              type="button"
            >
              <Avatar>
                <AvatarFallback>
                  <UserRoundIcon className="size-4" />
                </AvatarFallback>
              </Avatar>
            </button>
          }
        />
      </div>
    </header>
  );
});
