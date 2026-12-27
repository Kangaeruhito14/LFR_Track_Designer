/** The colour choice in the footer. The studio has the same setting in its View menu. */
import { type Settings, loadSettings, saveSettings } from '@/storage/settings';

const box = document.querySelector<HTMLFieldSetElement>('.theme');
if (box) {
  const buttons = [...box.querySelectorAll<HTMLInputElement>('input')];
  const show = (): void => {
    const { theme } = loadSettings();
    for (const b of buttons) b.checked = b.value === theme;
  };
  box.addEventListener('change', (e) => {
    saveSettings({ ...loadSettings(), theme: (e.target as HTMLInputElement).value as Settings['theme'] });
    dispatchEvent(new Event('trackforge:theme'));
  });
  // Another tab may have changed it.
  addEventListener('storage', () => {
    show();
    dispatchEvent(new Event('trackforge:theme'));
  });
  show();
  // It needs this script, so it only appears once the script runs.
  box.hidden = false;
}
