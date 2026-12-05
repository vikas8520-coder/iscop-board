// Appwrite Analytics — best-effort event tracking.
// Pageviews are automatic once a property is linked to the site; custom
// events (sign_up, task_created) POST to the analytics ingestion endpoint.
const PROPERTY_ID = import.meta.env.VITE_ANALYTICS_PROPERTY_ID || '6b149ff259fac09d10d2';

export function track(name: string, props?: Record<string, string>) {
  if (typeof window === 'undefined') return;
  const flat: string[] = [];
  if (props) for (const [k, v] of Object.entries(props)) flat.push(k, v);
  fetch(`https://cloud.appwrite.io/v1/analytics/${PROPERTY_ID}/events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Appwrite-Project': '6b140da70015b346e4cf',
      'X-Appwrite-Response-Format': '1.8.0',
    },
    body: JSON.stringify({
      name,
      url: window.location.href,
      domain: window.location.hostname,
      referrer: document.referrer || undefined,
      screen_width: window.screen.width,
      props: flat.length ? flat : undefined,
    }),
  }).catch(() => {});
}
