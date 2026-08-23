<script setup>
import { cn } from '@/lib/utils'

const props = defineProps({
  variant: { type: String, default: 'default' },
  size: { type: String, default: 'default' },
  class: { type: String, default: '' }
})
</script>

<template>
  <button :class="cn(
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-[0.78rem] font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 dk-lift',
    {
      'bg-primary text-primary-foreground shadow-[0_4px_10px_-4px_hsl(var(--primary)/0.4)] hover:shadow-[0_6px_14px_-5px_hsl(var(--primary)/0.45)] hover:bg-primary': props.variant === 'default',
      'bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90': props.variant === 'destructive',
      'border border-border bg-card text-foreground shadow-sm hover:bg-muted': props.variant === 'outline',
      'hover:bg-muted hover:text-foreground': props.variant === 'ghost',
      'bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80': props.variant === 'secondary',
      'bg-transparent text-foreground underline-offset-4 hover:underline': props.variant === 'link',
    },
    {
      'h-9 px-4 py-2': props.size === 'default',
      'h-7 rounded-md px-3 text-xs': props.size === 'sm',
      'h-10 rounded-lg px-8': props.size === 'lg',
      'h-9 w-9 p-2': props.size === 'icon',
    },
    props.class
  )">
    <slot />
  </button>
</template>
