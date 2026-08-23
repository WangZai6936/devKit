<script setup>
import { ref, reactive, watch, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import TC from '@/lib/tableCore'
import { readFileToMatrix } from '@/lib/fileReader'
import { highlightSQL, download } from '@/lib/utils'
import EditableGrid from '@/components/EditableGrid.vue'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Upload, FileCode, Trash, Table2, Copy, Download, ClipboardPaste } from 'lucide-vue-next'

const router = useRouter()

const PREVIEW_LIMIT = 80000

const state = reactive({
  dialect: 'mysql',
  matrix: [],
  sourceName: '',
  tableName: 'my_table',
  hasHeader: true,
  keyCols: [0],
  nullMode: 'skip',
  txn: true
})

const analysis = computed(() => TC.analyze(state.matrix, state.hasHeader))
const sql = ref('')
const generating = ref(false)

const upd = computed(() => {
  if (!analysis.value) return { count: 0, skippedRows: 0, emptyKeys: 0, warnings: [], lines: [] }
  return TC.genUpdates(analysis.value, {
    dialect: state.dialect,
    tableName: state.tableName,
    keyCols: state.keyCols,
    emptyMode: state.nullMode,
    trim: true,
    txn: state.txn
  })
})

function generate() {
  if (!analysis.value) { sql.value = ''; return }
  generating.value = true
  sql.value = TC.compose([{ title: 'UPDATE 数据', lines: upd.value.lines }])
  generating.value = false
}

watch(() => [
  state.dialect, state.matrix, state.hasHeader, state.tableName,
  state.keyCols, state.nullMode, state.txn
], generate, { deep: true })

generate()

const previewHtml = computed(() => {
  if (!sql.value) return '<span class="opacity-50">-- 结果将显示在这里</span>'
  if (sql.value.length <= PREVIEW_LIMIT) return highlightSQL(sql.value)
  const lines = sql.value.split('\n')
  let acc = ''
  let cut = 0
  for (let i = 0; i < lines.length; i++) {
    if (acc.length + lines[i].length + 1 > PREVIEW_LIMIT) { cut = i; break }
    acc += lines[i] + '\n'
  }
  const remaining = lines.length - cut
  return highlightSQL(acc) +
    '\n<span class="sql-cmt">-- ──────────────────────────────────────</span>' +
    '\n<span class="sql-cmt">-- ⚠ 预览已截断：此处之后还有 ' + remaining.toLocaleString() + ' 行 (' + (sql.value.length - acc.length).toLocaleString() + ' 字符)</span>' +
    '\n<span class="sql-cmt">-- 完整 SQL 共 ' + sql.value.length.toLocaleString() + ' 字符 (' + (sql.value.length / 1024).toFixed(1) + ' KB)，请点「复制」或「下载」获取</span>' +
    '\n<span class="sql-cmt">-- ──────────────────────────────────────</span>'
})

const truncated = computed(() => sql.value.length > PREVIEW_LIMIT)

const chips = computed(() => {
  if (!analysis.value) return []
  const whereNames = state.keyCols.map(k => analysis.value.colNames[k] || '?')
  const list = [
    { label: TC.DIALECTS[state.dialect].label, variant: 'default' },
    { label: `${analysis.value.dataRows.length.toLocaleString()} 行 × ${analysis.value.colCount} 列`, variant: 'outline' },
    { label: 'WHERE ' + whereNames.join(' AND '), variant: 'outline' }
  ]
  if (upd.value.count) list.push({ label: `${upd.value.count} 条 UPDATE`, variant: 'success' })
  if (upd.value.skippedRows) list.push({ label: `跳过 ${upd.value.skippedRows} 行`, variant: 'warning' })
  if (upd.value.emptyKeys) list.push({ label: `${upd.value.emptyKeys} 行条件列空`, variant: 'destructive' })
  if (truncated.value) list.push({ label: '预览已截断', variant: 'warning' })
  list.push({ label: `${(sql.value.length / 1024).toFixed(1)} KB`, variant: 'outline' })
  return list
})

const warn = computed(() => {
  if (!analysis.value) return ''
  if (!sql.value && !upd.value.warnings.length) return '没有可生成的语句，请检查数据。'
  return upd.value.warnings.join(' ')
})

const fileInput = ref(null)
async function upload(e) {
  const f = e.target.files?.[0]
  if (!f) return
  try {
    const m = await readFileToMatrix(f)
    state.matrix = m
    state.sourceName = f.name
    fileInput.value.value = ''
  } catch (err) {
    alert(err.message)
  }
}

function onPaste(e) {
  const text = (e.clipboardData || window.clipboardData).getData('text/plain')
  if (text && text.trim()) {
    e.preventDefault()
    state.matrix = TC.parseDelimited(text, TC.detectDelimiter(text))
    state.sourceName = '粘贴'
  }
}

function onDrop(e) {
  dragOver.value = false
  const f = e.dataTransfer?.files?.[0]
  if (f) readFileToMatrix(f).then(m => { state.matrix = m; state.sourceName = f.name }).catch(err => alert(err.message))
}

function onWindowPaste(e) {
  if (state.matrix.length) return
  const text = (e.clipboardData || window.clipboardData).getData('text/plain')
  if (text && text.trim()) {
    e.preventDefault()
    state.matrix = TC.parseDelimited(text, TC.detectDelimiter(text))
    state.sourceName = '粘贴'
  }
}

onMounted(() => window.addEventListener('paste', onWindowPaste))
onUnmounted(() => window.removeEventListener('paste', onWindowPaste))

const showPasteModal = ref(false)
const pasteTextValue = ref('')

async function pasteFromClipboard() {
  try {
    const text = await navigator.clipboard.readText()
    if (text && text.trim()) {
      state.matrix = TC.parseDelimited(text, TC.detectDelimiter(text))
      state.sourceName = '粘贴'
      return
    }
  } catch (err) {
    // 权限被拒绝或不在安全上下文，回退到弹窗
  }
  showPasteModal.value = true
}

function confirmPaste() {
  if (pasteTextValue.value.trim()) {
    state.matrix = TC.parseDelimited(pasteTextValue.value, TC.detectDelimiter(pasteTextValue.value))
    state.sourceName = '粘贴'
  }
  pasteTextValue.value = ''
  showPasteModal.value = false
}

function loadExample() {
  state.matrix = [
    ['商品编号', '仓库编码', '新价格', '调整原因'],
    [1001, 'WH-A', 5.5, '进货价上调'],
    [1002, 'WH-B', '', '清仓处理'],
    [1003, 'WH-A', 12.8, ''],
    ['', 'WH-B', 3.9, '缺编号，条件列为空'],
    [1004, 'WH-C', '', '']
  ]
  state.sourceName = '示例数据'
}

function clear() {
  state.matrix = []
  state.sourceName = ''
  sql.value = ''
}

const copyStatus = ref('')
async function copySql() {
  try {
    await navigator.clipboard.writeText(sql.value)
    copyStatus.value = '已复制 ' + sql.value.length.toLocaleString() + ' 字符'
    setTimeout(() => copyStatus.value = '', 2000)
  } catch (err) {
    copyStatus.value = '复制失败：' + err.message
    setTimeout(() => copyStatus.value = '', 3000)
  }
}

function downloadSql() {
  if (!sql.value) return
  download(TC.sanitizeName(state.tableName, 'update') + '.sql', sql.value)
}

function toggleKey(c) {
  const idx = state.keyCols.indexOf(c)
  if (idx === -1) state.keyCols.push(c)
  else state.keyCols.splice(idx, 1)
  state.keyCols.sort((a, b) => a - b)
  if (!state.keyCols.length) state.keyCols = [0]
}

const dragOver = ref(false)
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-start justify-between">
      <h1 class="text-[1.45rem] font-bold tracking-tight leading-tight">EXCEL 转 UPDATE</h1>
      <Button variant="outline" size="sm" @click="router.push('/')">← 返回</Button>
    </div>

    <Card>
      <CardHeader class="pb-3">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle class="flex items-center gap-2">
              <Table2 class="h-4 w-4" /> 数据
              <Badge v-if="state.sourceName" variant="secondary" class="ml-1">{{ state.sourceName }}</Badge>
            </CardTitle>
            <CardDescription class="mt-1">粘贴、上传或载入示例数据</CardDescription>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <div class="inline-flex flex-wrap gap-0 rounded-[10px] border border-border bg-muted p-0.5">
              <button v-for="d in ['mysql','postgresql','sqlserver','oracle','sqlite']" :key="d"
                class="px-2.5 py-1 text-[0.78rem] font-medium rounded-[8px] transition-all"
                :class="state.dialect === d ? 'bg-primary text-primary-foreground shadow-[0_4px_10px_-4px_hsl(var(--primary)/0.4)]' : 'text-muted-foreground hover:text-foreground'"
                @click="state.dialect = d">
                {{ TC.DIALECTS[d].label }}
              </button>
            </div>
            <input ref="fileInput" type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,.ods" class="hidden" @change="upload">
            <Button size="sm" @click="fileInput?.click()"><Upload class="h-4 w-4 mr-1" /> 上传</Button>
            <Button variant="outline" size="sm" @click="pasteFromClipboard"><ClipboardPaste class="h-4 w-4 mr-1" /> 粘贴</Button>
            <Button variant="outline" size="sm" @click="loadExample">示例</Button>
            <Button variant="outline" size="sm" @click="clear"><Trash class="h-4 w-4" /></Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div v-if="!state.matrix.length"
          tabindex="0"
          class="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground outline-none focus:border-primary"
          :class="dragOver ? 'border-primary bg-primary/5' : ''"
          @dragover.prevent="dragOver = true"
          @dragleave="dragOver = false"
          @drop.prevent="onDrop"
          @paste="onPaste">
          <p class="font-medium">把数据粘贴到这里</p>
          <p class="mt-1 opacity-70">点「粘贴」按钮 / Ctrl+V / 拖入文件 / 上传</p>
        </div>
        <EditableGrid v-else v-model="state.matrix" :has-header="state.hasHeader" />
      </CardContent>
    </Card>

    <div class="grid gap-6 lg:grid-cols-3">
      <Card class="lg:col-span-1">
        <CardHeader>
          <CardTitle class="text-base">生成选项</CardTitle>
        </CardHeader>
        <CardContent class="space-y-4">
          <div class="space-y-1.5">
            <Label for="utname">表名</Label>
            <Input id="utname" v-model="state.tableName" />
          </div>
          <div class="space-y-1.5">
            <Label>WHERE 条件列（可多选，AND 连接）</Label>
            <div class="rounded-md border p-2 space-y-0.5 max-h-40 overflow-y-auto">
              <label v-for="(name, c) in analysis?.colNames || []" :key="'k' + c"
                class="flex items-center gap-2 text-sm cursor-pointer p-1.5 hover:bg-muted rounded">
                <input type="checkbox" class="h-4 w-4 rounded accent-primary" :checked="state.keyCols.includes(c)" @change="toggleKey(c)">
                <span class="font-mono">{{ name }}</span>
              </label>
              <p v-if="!analysis" class="text-xs text-muted-foreground p-1">加载数据后显示可选列</p>
            </div>
          </div>
          <div class="space-y-1.5">
            <Label for="umode">空单元格策略</Label>
            <Select id="umode" v-model="state.nullMode">
              <option value="skip">跳过该列（不覆盖原值，推荐）</option>
              <option value="null">写 NULL</option>
              <option value="empty">写空字符串 ''</option>
            </Select>
          </div>
          <div class="flex items-center justify-between">
            <Label for="uhdr">首行为列名</Label>
            <Switch id="uhdr" v-model="state.hasHeader" />
          </div>
          <div class="flex items-center justify-between">
            <Label for="utxn">事务包裹</Label>
            <Switch id="utxn" v-model="state.txn" />
          </div>
        </CardContent>
      </Card>

      <Card class="lg:col-span-2">
        <CardHeader>
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle class="flex items-center gap-2 text-base">
                <FileCode class="h-4 w-4" /> SQL 输出
                <span v-if="generating" class="text-xs text-muted-foreground animate-pulse">生成中…</span>
              </CardTitle>
              <CardDescription class="mt-1">实时生成结果</CardDescription>
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              <Badge v-for="c in chips" :key="c.label" :variant="c.variant">{{ c.label }}</Badge>
            </div>
            <div class="flex items-center gap-2 ml-auto">
              <span v-if="copyStatus" class="text-xs text-muted-foreground">{{ copyStatus }}</span>
              <Button variant="outline" size="sm" @click="copySql"><Copy class="h-4 w-4 mr-1" /> 复制</Button>
              <Button size="sm" @click="downloadSql"><Download class="h-4 w-4 mr-1" /> 下载</Button>
            </div>
          </div>
        </CardHeader>
        <CardContent class="space-y-3">
          <div v-if="warn" class="rounded-md border border-orange-500/30 bg-orange-500/10 p-3 text-sm text-orange-700 dark:text-orange-300">{{ warn }}</div>
          <pre class="sql-out rounded-xl border border-border p-4 mono text-[0.78rem] leading-[1.65] overflow-auto max-h-[60vh] fade-in" v-html="previewHtml"></pre>
        </CardContent>
      </Card>
    </div>

    <!-- 粘贴弹窗 -->
    <div v-if="showPasteModal" class="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm" @click.self="showPasteModal = false; pasteTextValue = ''">
      <div class="w-full max-w-2xl rounded-xl border bg-card p-6 shadow-lg">
        <h3 class="text-lg font-semibold mb-2">粘贴数据</h3>
        <p class="text-sm text-muted-foreground mb-3">从 Excel 复制区域后在此处 Ctrl+V 粘贴，或直接输入 CSV/TSV 文本：</p>
        <textarea
          v-model="pasteTextValue"
          class="w-full h-48 rounded-md border border-input bg-transparent p-3 font-mono text-sm outline-none focus:ring-1 focus:ring-ring"
          placeholder="列1	列2	列3&#10;值1	值2	值3"
          autofocus
        ></textarea>
        <div class="flex justify-end gap-2 mt-4">
          <Button variant="outline" size="sm" @click="showPasteModal = false; pasteTextValue = ''">取消</Button>
          <Button size="sm" @click="confirmPaste">确认粘贴</Button>
        </div>
      </div>
    </div>
  </div>
</template>
