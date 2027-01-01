import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
  {
    variants: {
      variant: {
        owner: 'bg-accent-soft text-accent border-accent-border',
        editor: 'bg-editor-bg text-editor-fg border-editor-border',
        viewer: 'bg-surface-muted text-ink-muted border-border',
        success: 'bg-success-bg text-success-fg border-success-border',
        warn: 'bg-warn-bg text-warn-fg border-warn-border',
        danger: 'bg-danger-bg text-danger-fg border-danger-border',
      },
    },
    defaultVariants: {
      variant: 'viewer',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
