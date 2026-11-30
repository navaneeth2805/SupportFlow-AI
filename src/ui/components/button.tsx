import * as React from 'react';
import {Slot} from '@radix-ui/react-slot';
import {cva,type VariantProps} from 'class-variance-authority';
import {twMerge} from 'tailwind-merge';
const variants=cva('inline-flex items-center justify-center gap-2 rounded-lg font-medium disabled:pointer-events-none disabled:opacity-50',{
 variants:{variant:{default:'primary',outline:'border',ghost:'icon'},size:{default:'px-3 py-2',icon:'p-2'}},
 defaultVariants:{variant:'default',size:'default'}
});
type ButtonProps=React.ButtonHTMLAttributes<HTMLButtonElement>&VariantProps<typeof variants>&{asChild?:boolean};
export const Button=React.forwardRef<HTMLButtonElement,ButtonProps>(function Button({asChild=false,variant,size,className,...props},ref){
 const Component=asChild?Slot:'button';return <Component ref={ref} className={twMerge(variants({variant,size}),className)} {...props}/>;
});

