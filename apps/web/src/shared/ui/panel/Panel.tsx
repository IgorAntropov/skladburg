import type {
  HTMLAttributes,
  ReactElement,
} from 'react';

import { cn } from '@/shared/lib/cn';

export type PanelProps = HTMLAttributes<HTMLElement> & {
  as?: 'aside' | 'div' | 'header' | 'section' | undefined;
  solid?: boolean | undefined;
};

const PANEL_CLASS_NAME = 'rounded-panel border border-line text-on-panel shadow-panel';

export const Panel = ({ as: Tag = 'div', className, solid = false, ...rest }: PanelProps): ReactElement => {
  const surfaceClassName = solid ? 'bg-panel-solid' : 'bg-panel backdrop-blur-panel';
  return <Tag {...rest} className={cn(PANEL_CLASS_NAME, surfaceClassName, className)} />;
};
