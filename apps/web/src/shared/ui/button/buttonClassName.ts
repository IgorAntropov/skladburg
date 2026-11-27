import { cn } from '@/shared/lib/cn';

import type {
  ButtonSizeValue,
  ButtonVariantValue,
} from './buttonTypes';

const BUTTON_BASE_CLASS_NAME = [
  'inline-flex touch-manipulation items-center justify-center gap-2 rounded-control border py-2 font-medium select-none',
  'motion-safe:transition-[background-color,border-color,color,filter,scale] motion-safe:duration-(--duration-press) motion-safe:ease-out',
  'enabled:not-aria-disabled:motion-safe:active:scale-[0.97]',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
  'aria-busy:cursor-progress disabled:cursor-not-allowed aria-disabled:not-aria-busy:cursor-not-allowed',
].join(' ');

const BUTTON_SIZE_CLASS_NAMES: Readonly<Record<ButtonSizeValue, string>> = {
  lg: 'min-h-12 px-6 text-base',
  md: 'min-h-11 px-4 text-base',
};

const LINK_SIZE_CLASS_NAMES: Readonly<Record<ButtonSizeValue, string>> = {
  lg: 'min-h-12 text-base',
  md: 'min-h-11 text-sm',
};

const BUTTON_HOVER_BACKGROUND_CLASS_NAME = 'enabled:not-aria-disabled:not-aria-expanded:not-active:hover:bg-hover';

const GHOST_CLASS_NAME = [
  'border-transparent bg-transparent text-link',
  BUTTON_HOVER_BACKGROUND_CLASS_NAME,
  'enabled:not-aria-disabled:hover:text-on-panel',
  'enabled:not-aria-disabled:active:bg-line enabled:not-aria-disabled:active:text-on-panel',
  'aria-expanded:bg-line aria-expanded:text-on-panel',
  'disabled:text-on-panel-muted aria-disabled:not-aria-busy:text-on-panel-muted',
].join(' ');

const BUTTON_VARIANT_CLASS_NAMES: Readonly<Record<ButtonVariantValue, string>> = {
  ghost: GHOST_CLASS_NAME,
  link: cn(GHOST_CLASS_NAME, '-mx-1 px-1 underline underline-offset-2'),
  neutral: [
    'border-transparent bg-transparent text-on-panel',
    BUTTON_HOVER_BACKGROUND_CLASS_NAME,
    'enabled:not-aria-disabled:active:bg-line',
    'aria-expanded:bg-line',
    'disabled:text-on-panel-muted aria-disabled:not-aria-busy:text-on-panel-muted',
  ].join(' '),
  primary: [
    'border-transparent bg-primary text-on-primary',
    'enabled:not-aria-disabled:hover:brightness-90 enabled:not-aria-disabled:active:brightness-75',
    'disabled:border-line disabled:bg-hover disabled:text-on-panel-muted',
    'aria-disabled:not-aria-busy:border-line aria-disabled:not-aria-busy:bg-hover aria-disabled:not-aria-busy:text-on-panel-muted',
  ].join(' '),
  secondary: [
    'border-line-strong bg-transparent text-link',
    'enabled:not-aria-disabled:hover:border-on-panel-muted',
    BUTTON_HOVER_BACKGROUND_CLASS_NAME,
    'enabled:not-aria-disabled:hover:text-on-panel',
    'enabled:not-aria-disabled:active:bg-line enabled:not-aria-disabled:active:text-on-panel',
    'aria-expanded:bg-line aria-expanded:text-on-panel',
    'disabled:border-line disabled:text-on-panel-muted',
    'aria-disabled:not-aria-busy:border-line aria-disabled:not-aria-busy:text-on-panel-muted',
  ].join(' '),
};

interface ButtonClassNameOptionsValue {
  size?: ButtonSizeValue | undefined;
  variant?: ButtonVariantValue | undefined;
}

export const buttonClassName = ({ size = 'md', variant = 'primary' }: ButtonClassNameOptionsValue): string => {
  const sizeClassName = variant === 'link' ? LINK_SIZE_CLASS_NAMES[size] : BUTTON_SIZE_CLASS_NAMES[size];
  return cn(BUTTON_BASE_CLASS_NAME, sizeClassName, BUTTON_VARIANT_CLASS_NAMES[variant]);
};
