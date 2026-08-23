<script setup>
import { cn } from '@/lib/utils'
const props = defineProps({ class: { type: String, default: '' } })
</script>

<template>
  <div :class="cn('rounded-2xl border bg-card text-card-foreground dk-card-shadow transition-shadow', props.class)">
    <slot />
  </div>
</template>
