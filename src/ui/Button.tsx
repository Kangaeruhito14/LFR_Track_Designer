/** Buttons with words, and buttons that only show an icon. */
import { type ButtonHTMLAttributes, forwardRef } from 'react';
import { Icon, type IconName } from './Icon';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: 'plain' | 'primary' | 'go' | 'quiet' | 'danger';
  icon?: IconName;
  small?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ tone = 'plain', icon, small, className = '', children, ...rest }, ref) {
  return (
    <button ref={ref} type="button" className={`btn btn-${tone}${small ? ' btn-small' : ''} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={small ? 16 : 18} />}
      {children && <span>{children}</span>}
    </button>
  );
});

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  /** Read out, and shown when the pointer rests on the button. */
  label: string;
  keys?: string;
  pressed?: boolean;
  tip?: 'below' | 'above' | 'right' | 'left';
  size?: number;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, keys, pressed, tip = 'below', size, className = '', ...rest }, ref,
) {
  return (
    <button
      ref={ref} type="button" className={`icon-btn ${className}`} aria-label={label} aria-pressed={pressed} data-tip={keys ? `${label}  ${keys}` : label} data-tip-side={tip} {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  );
});
