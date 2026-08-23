<script setup>
import { cn } from '@/lib/utils'
import { computed } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  class: { type: String, default: '' }
})
const emit = defineEmits(['update:modelValue'])

const classes = computed(() => cn(
  'flex h-9 w-full rounded-[10px] border border-border bg-muted px-3 py-1 text-[0.82rem] shadow-sm transition-all outline-none placeholder:text-muted-foreground/60 focus:border-primary/60 focus:bg-card focus:ring-2 focus:ring-primary/10 disabled:cursor-not-allowed disabled:opacity-50',
  props.class
))
</script>

<template>
  <input
    :value="props.modelValue"
    @input="emit('update:modelValue', $event.target.value)"
    :class="classes"
  />
</template>
