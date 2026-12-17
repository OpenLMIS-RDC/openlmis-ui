type AnalyticsWindow = Window & {
  dataLayer?: IArguments[];
  gtag?: (...args: unknown[]) => void;
};

const SCRIPT_ID = 'openlmis-google-analytics';
const RESET_LINK = /\/reset-?password\//i;

export function loadGoogleAnalytics(tag: string | undefined) {
  if (!tag?.startsWith('G-') || document.getElementById(SCRIPT_ID)) return;
  if (opensResetLink()) return;

  const analytics: AnalyticsWindow = window;
  analytics.dataLayer ??= [];
  const { dataLayer } = analytics;
  const gtag: NonNullable<AnalyticsWindow['gtag']> = function () {
    // biome-ignore lint/complexity/noArguments: gtag.js reads only Arguments objects
    dataLayer.push(arguments);
  };
  analytics.gtag = gtag;
  gtag('js', new Date());
  gtag('config', tag);

  const script = document.createElement('script');
  script.id = SCRIPT_ID;
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tag)}`;
  document.head.append(script);
}

function opensResetLink() {
  let url = window.location.href;
  try {
    for (let round = 0; round < 5; round++) {
      if (RESET_LINK.test(url)) return true;
      const decoded = decodeURIComponent(url);
      if (decoded === url) return false;
      url = decoded;
    }
  } catch {}
  return true;
}
