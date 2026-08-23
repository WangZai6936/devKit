<script setup>
import { useRouter } from 'vue-router'
import { cn } from '@/lib/utils'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

const router = useRouter()

const tools = [
  { id: 'excel-to-insert', name: 'EXCEL 转 INSERT', desc: 'Excel / CSV → 建表 + 批量 INSERT；自动推断列类型，5 种 SQL 方言', icon: '▦', accent: 'from-blue-500 to-cyan-500' },
  { id: 'excel-to-update', name: 'EXCEL 转 UPDATE', desc: '按条件列批量 UPDATE；支持多条件列 AND 连接，事务包裹可整体回滚', icon: '⟳', accent: 'from-violet-500 to-purple-500' }
]
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-[1.45rem] font-bold tracking-tight leading-tight">工作台</h1>
      <p class="text-muted-foreground text-[0.8rem] mt-1">选择下方的 SQL 工具开始处理数据。</p>
    </div>

    <div class="dk-bento md:grid-cols-2 xl:grid-cols-3">
      <Card
        v-for="t in tools" :key="t.id"
        class="cursor-pointer group fade-in"
        @click="router.push('/' + t.id)"
      >
        <CardHeader>
          <div class="flex items-center gap-3">
            <div :class="cn('flex h-10 w-10 items-center justify-center rounded-xl text-white text-lg shadow-lg bg-gradient-to-br', t.accent)">
              {{ t.icon }}
            </div>
            <div>
              <CardTitle class="text-[0.9rem]">{{ t.name }}</CardTitle>
              <CardDescription class="mt-0.5">{{ t.desc }}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent class="flex justify-end">
          <Button size="sm" class="opacity-80 group-hover:opacity-100">打开 →</Button>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
