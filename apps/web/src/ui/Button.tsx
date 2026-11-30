import type { ButtonHTMLAttributes } from 'react';
import styles from './Button.module.css';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `primary` nur für die Hauptaktion eines Bildschirms (NFA-DES-03). */
  readonly variant?: 'primary' | 'secondary';
  readonly fullWidth?: boolean;
}

export function Button({
  variant = 'secondary',
  fullWidth = false,
  type = 'button',
  className,
  ...rest
}: ButtonProps) {
  const classes = [
    styles['button'],
    styles[variant],
    fullWidth ? styles['fullWidth'] : undefined,
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return <button type={type} className={classes} {...rest} />;
}
