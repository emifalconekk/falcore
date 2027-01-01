import { changeOnItsWay } from './api';

const FIELDS = 'textarea, input:not([type=checkbox], [type=radio])';

/** True while loading the page again would lose something: a text, a change on its way, a message that did not arrive, an undo. */
function busy(): boolean {
  return changeOnItsWay()
    || document.querySelector('.unsent, .toast.on button') !== null
    || [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(FIELDS)].some((field) => field.value !== '');
}

/**
 * Shows a new version as soon as the phone has it. The installed app opens with the version it already had while the new one
 * downloads, and coming back to it loads nothing, so without this a change only shows the second time the app is opened.
 */
export function showNewVersions() {
  const worker = navigator.serviceWorker;
  // Without a controller this is the first install: the page already is the newest version.
  if (!worker?.controller) return;
  let waiting = false;
  const show = () => {
    if (waiting && !busy()) location.reload();
  };
  worker.addEventListener('controllerchange', () => {
    waiting = true;
    show();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (waiting) return show();
    // Without signal there is nothing to look for.
    void worker.getRegistration().then((registration) => registration?.update()).catch(() => {});
  });
}
