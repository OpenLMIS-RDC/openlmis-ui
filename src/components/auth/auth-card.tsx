import { Link } from '@tanstack/react-router';
import { Loader2Icon } from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '@/components/app-shell/language-switcher';
import { Logo } from '@/components/app-shell/logo';
import { ThemeSwitcher } from '@/components/app-shell/theme-switcher';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldGroup } from '@/components/ui/field';
import { useAppConfigurationStore, useAppName } from '@/lib/app-configuration';

export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation();
  const appName = useAppName();
  const name = useAppConfigurationStore((state) => state.configuration.appName);
  const hasCustomLogo = useAppConfigurationStore((state) => !!state.configuration.logo);

  return (
    <section className="@container relative flex min-h-svh w-full flex-col items-center justify-center bg-muted px-4 pt-16 pb-8 text-foreground dark:bg-background">
      <title>{`${title} - ${appName}`}</title>
      <div className="absolute top-4 end-4 flex items-center gap-1">
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>

      <div className="rdc-auth-branding grid w-full max-w-sm items-center gap-4 rounded-2xl p-3 shadow-sm @2xl:max-w-2xl @2xl:grid-cols-2 @2xl:p-4">
        <div className="flex min-w-0 flex-col items-center gap-2 px-2 py-1 @2xl:gap-3 @2xl:py-4">
          <img
            alt=""
            className="size-12 object-contain @2xl:size-24"
            height={400}
            src={`${import.meta.env.BASE_URL}rdc/logo-map.png`}
            width={400}
          />
          <div className="flex max-w-full flex-col items-center gap-1 rounded-lg bg-rdc-paper px-2 pb-2 @2xl:gap-3 @2xl:bg-transparent @2xl:p-0">
            {hasCustomLogo ? (
              <Logo className="h-16 max-w-full object-contain" />
            ) : (
              <img
                alt=""
                className="h-auto w-64 max-w-full rounded-lg bg-rdc-paper object-contain"
                height={214}
                src={`${import.meta.env.BASE_URL}rdc/logo-header-1.png`}
                width={640}
              />
            )}
            {name ? (
              <span className="text-center text-xl font-bold text-rdc-ink">{name}</span>
            ) : (
              <bdi
                className="font-rdc-wordmark text-4xl leading-none font-bold text-rdc-blue italic @2xl:text-5xl"
                lang="en"
              >
                LOGIMEV
              </bdi>
            )}
          </div>
        </div>
        <div className="rdc-auth-form min-w-0">
          <Card>
            {children}
            <CardFooter align="center">
              <p className="text-muted-foreground text-sm">
                {t('login.powered-by')}{' '}
                <a
                  className="text-card-foreground underline underline-offset-4"
                  href="https://openlmis.org/"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  OpenLMIS
                </a>
                .
              </p>
            </CardFooter>
          </Card>
        </div>
      </div>
    </section>
  );
}

export function AuthHeader({ children }: { children: ReactNode }) {
  return <CardHeader align="center">{children}</CardHeader>;
}

const focusOnMount = (element: HTMLElement | null) => element?.focus();

type AuthTitleProps = {
  /** Takes focus as it appears, for a card that replaces the form the user was in. */
  focus?: boolean;
  children: ReactNode;
};

export function AuthTitle({ focus = false, children }: AuthTitleProps) {
  return (
    <div
      className="outline-none"
      ref={focus ? focusOnMount : undefined}
      tabIndex={focus ? -1 : undefined}
    >
      <CardTitle aria-level={1} role="heading" size="lg">
        {children}
      </CardTitle>
    </div>
  );
}

export function AuthForm({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form noValidate onSubmit={submit}>
      <FieldGroup>{children}</FieldGroup>
    </form>
  );
}

export function AuthSubmit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    // Focusable while pending, so pressing it does not drop keyboard focus.
    <Button disabled={pending} focusableWhenDisabled={pending} type="submit" width="full">
      {pending && <Loader2Icon className="animate-spin" data-icon="inline-start" />}
      {children}
    </Button>
  );
}

type AuthLinkProps = {
  to: '/login' | '/forgot-password';
  newTab?: boolean;
  children: ReactNode;
};

export function AuthLink({ to, newTab = false, children }: AuthLinkProps) {
  return (
    <Link
      className="rounded-sm text-card-foreground text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      target={newTab ? '_blank' : undefined}
      to={to}
    >
      {children}
    </Link>
  );
}
