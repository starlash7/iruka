import type { ButtonHTMLAttributes } from 'react';

/** `icon` is for a button that shows only a picture; it always needs an aria-label. Looks are set in styles.css. */
export function Button({
  variant = 'primary',
  size,
  icon = false,
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'lg' | 'sm';
  icon?: boolean;
}) {
  const look = [
    'ui-button',
    `ui-button--${variant}`,
    size && `ui-button--${size}`,
    icon && 'ui-button--icon',
    className,
  ];
  return <button type={type} className={look.filter(Boolean).join(' ')} {...props} />;
}
