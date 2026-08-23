<script setup>
import { cn } from '@/lib/utils'

const props = defineProps({
  variant: { type: String, default: 'default' },
  class: { type: String, default: '' }
})
</script>

<template>
  <div :class="cn(
    'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[0.72rem] font-medium transition-colors',
    {
      'bg-primary/12 text-primary': props.variant === 'default',
      'bg-muted text-muted-foreground': props.variant === 'secondary',
      'bg-destructive/12 text-destructive': props.variant === 'destructive',
      'bg-orange-500/12 text-orange-600 dark:text-orange-400': props.variant === 'warning',
      'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400': props.variant === 'success',
      'border border-border bg-card text-foreground hover:bg-muted': props.variant === 'outline',
    },
    props.class
  )">
    <slot />
  </div>
</template>
