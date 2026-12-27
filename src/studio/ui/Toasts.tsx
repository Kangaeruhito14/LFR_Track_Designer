/** Short messages at the bottom. They never carry anything that has to be seen to go on working. */
import { dismiss, useStudio } from '../state/store';
import { Icon } from './Icon';

export function Toasts() {
  const toasts = useStudio((s) => s.toasts);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`}>
          {t.tone !== 'plain' && <Icon name={t.tone === 'good' ? 'check' : 'warning'} size={16} />}
          <span>{t.text}</span>
          {t.action && <button type="button" className="toast-action" onClick={() => { t.action?.run(); dismiss(t.id); }}>{t.action.label}</button>}
          <button type="button" className="toast-close" aria-label="Close message" onClick={() => dismiss(t.id)}><Icon name="close" size={14} /></button>
        </div>
      ))}
    </div>
  );
}
