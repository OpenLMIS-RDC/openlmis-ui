import { useTranslation } from 'react-i18next';
import { Logo } from '@/components/app-shell/logo';
import { useAppConfigurationStore } from '@/lib/app-configuration';

export function RdcBrandBanner() {
  const { t } = useTranslation();
  const name = useAppConfigurationStore((state) => state.configuration.appName);
  const hasCustomLogo = useAppConfigurationStore((state) => !!state.configuration.logo);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b pb-4">
      {hasCustomLogo ? (
        <Logo alt="" className="h-10 max-w-44 object-contain" />
      ) : (
        <img
          alt=""
          className="h-10 w-auto shrink-0 rounded-sm bg-rdc-paper @3xl/main:h-12"
          height={251}
          src={`${import.meta.env.BASE_URL}rdc/logo-header-3.png`}
          width={1080}
        />
      )}
      {name ? (
        <span className="text-lg font-semibold">{name}</span>
      ) : (
        <>
          <bdi
            className="shrink-0 font-rdc-wordmark text-4xl leading-none font-bold text-rdc-blue italic @3xl/main:text-5xl"
            lang="en"
          >
            LOGIMEV
          </bdi>
          <span className="min-w-0 max-w-96 basis-full text-sm leading-snug font-medium @3xl/main:basis-auto">
            {t('rdc.brand-caption')}
          </span>
        </>
      )}
    </div>
  );
}
