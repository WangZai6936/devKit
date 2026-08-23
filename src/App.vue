<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Moon, Sun, Menu, Search } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

const isDark = ref(false)

function applyDark(val) {
  isDark.value = val
  const el = document.documentElement
  if (val) el.classList.add('dark')
  else el.classList.remove('dark')
  localStorage.setItem('sqlv2-theme', val ? 'dark' : 'light')
}

function toggleDark() {
  applyDark(!isDark.value)
}

onMounted(() => {
  const saved = localStorage.getItem('sqlv2-theme')
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
  applyDark(saved ? saved === 'dark' : prefersDark)
})

const route = useRoute()
const router = useRouter()

const allTools = [
  { id: 'excel-to-insert', group: 'SQL 工具', name: 'EXCEL 转 INSERT', desc: 'Excel/CSV → 建表 + 批量插入', icon: '▦' },
  { id: 'excel-to-update', group: 'SQL 工具', name: 'EXCEL 转 UPDATE', desc: '按条件列批量 UPDATE，支持 AND', icon: '⟳' }
]

const search = ref('')

const filteredTools = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return allTools
  return allTools.filter(t => (t.name + ' ' + t.desc + ' ' + t.group).toLowerCase().includes(q))
})

const groups = computed(() => {
  const map = {}
  filteredTools.value.forEach(t => {
    (map[t.group] = map[t.group] || []).push(t)
  })
  return map
})

const mobileOpen = ref(false)
watch(() => route.path, () => { mobileOpen.value = false })

function goHome() { router.push('/') }

const pageTitle = computed(() => {
  const t = allTools.find(t => '/' + t.id === route.path)
  return t ? t.name : '工作台'
})
</script>

<template>
  <div class="min-h-screen bg-background text-foreground">
    <!-- Sidebar -->
    <aside :class="cn(
      'fixed left-0 top-0 z-40 h-screen w-64 flex flex-col border-r bg-card transition-transform duration-300 ease-in-out',
      mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
    )">
      <div class="flex h-16 items-center gap-3 border-b px-6">
        <div class="flex h-9 w-9 items-center justify-center rounded-xl text-primary-foreground text-lg shadow-lg"
             style="background: linear-gradient(135deg, hsl(var(--primary)), hsl(280 84% 60%)); box-shadow: 0 8px 20px -6px hsl(var(--primary) / 0.35);">
          🧰
        </div>
        <div>
          <div class="font-bold leading-none text-[1.05rem]">DevKit</div>
        </div>
      </div>

      <div class="flex-1 overflow-y-auto p-3">
        <div class="mb-4 hidden lg:block">
          <div class="relative flex items-center gap-2 rounded-full bg-muted border px-3 py-2">
            <Search class="h-4 w-4 text-muted-foreground shrink-0" />
            <input
              v-model="search"
              type="text"
              class="flex-1 bg-transparent border-none outline-none text-[0.83rem] placeholder:text-muted-foreground/60"
              placeholder="搜索工具"
            />
            <span class="text-[10px] text-muted-foreground/60 border rounded px-1.5 py-0 hidden xl:inline">⌘K</span>
          </div>
        </div>

        <div v-for="(items, group) in groups" :key="group" class="mb-5">
          <div class="mb-1 px-3 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground/60">{{ group }}</div>
          <nav class="space-y-0.5">
            <router-link
              v-for="t in items" :key="t.id" :to="'/' + t.id"
              :title="t.desc"
              :class="cn(
                'flex items-center gap-3 rounded-[10px] px-3 py-2 text-[0.82rem] font-medium transition-all duration-150',
                route.path === '/' + t.id
                  ? 'bg-primary/12 text-primary font-semibold shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.18)]'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )">
              <span class="text-base opacity-85">{{ t.icon }}</span>
              <span>{{ t.name }}</span>
            </router-link>
          </nav>
        </div>

        <p v-if="!filteredTools.length" class="px-3 py-4 text-sm text-muted-foreground">没有匹配的工具</p>
      </div>

    </aside>

    <!-- Backdrop -->
    <div v-if="mobileOpen" @click="mobileOpen = false" class="fixed inset-0 z-30 bg-black/40 lg:hidden" />

    <!-- Main -->
    <div class="flex min-h-screen flex-col lg:ml-64">
      <header class="sticky top-0 z-20 flex h-16 items-center gap-4 border-b bg-background/85 px-5 backdrop-blur-xl">
        <Button variant="ghost" size="icon" class="lg:hidden" @click="mobileOpen = !mobileOpen">
          <Menu class="h-5 w-5" />
        </Button>
        <div class="text-sm text-foreground font-medium">{{ pageTitle }}</div>
        <div class="ml-auto flex items-center gap-2">
          <Button variant="outline" size="icon" class="dk-lift" @click="toggleDark()">
            <Moon v-if="isDark" class="h-4 w-4" />
            <Sun v-else class="h-4 w-4" />
          </Button>
        </div>
      </header>

      <main class="flex-1 p-5 lg:p-6 max-w-[1600px] w-full mx-auto">
        <router-view />
      </main>


    </div>
  </div>
</template>
