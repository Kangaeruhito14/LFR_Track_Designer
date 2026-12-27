/** The studio shows one window at a time, and the store knows which. */
import { Dialog as Window, type DialogProps } from '@/ui/Dialog';
import { openDialog } from '../state/store';

export const closeDialog = (): void => openDialog(null);

export function Dialog({ onClose = closeDialog, ...rest }: Omit<DialogProps, 'onClose'> & Partial<Pick<DialogProps, 'onClose'>>) {
  return <Window onClose={onClose} {...rest} />;
}
