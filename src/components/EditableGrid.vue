<script setup>
import { ref, computed, watch } from 'vue'
import TC from '@/lib/tableCore'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  hasHeader: { type: Boolean, default: true }
})
const emit = defineEmits(['update:modelValue', 'structure'])

const CAP = 300
const note = ref('')

const matrix = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v)
})

function clone(rows) {
  return rows.map(r => [...r])
}

const colCount = computed(() => {
  let c = 0
  matrix.value.forEach(r => c = Math.max(c, r.length))
  return c
})

const dataStart = computed(() => props.hasHeader ? 1 : 0)
const dataRows = computed(() => Math.max(0, matrix.value.length - dataStart.value))
const renderCount = computed(() => Math.min(dataRows.value, CAP))

const colNames = computed(() => {
  const names = []
  for (let c = 0; c < colCount.value; c++) {
    const name = props.hasHeader ? TC.sanitizeName(matrix.value[0]?.[c], '列' + (c + 1)) : 'col_' + (c + 1)
    names.push(name)
  }
  return names
})

const colInfo = computed(() => {
  const data = matrix.value.slice(dataStart.value)
  const info = []
  for (let c = 0; c < colCount.value; c++) {
    info.push(TC.inferColumn(data.map(r => r[c])))
  }
  return info
})

watch(() => [matrix.value.length, props.hasHeader], () => {
  note.value = dataRows.value > CAP
    ? `共 ${dataRows.value.toLocaleString()} 行数据，为保持流畅仅渲染前 ${CAP} 行用于编辑；其余行在生成 SQL 时原样保留。`
    : ''
}, { immediate: true })

function ensureSize(m, rows, cols) {
  while (m.length < rows) m.push([])
  for (let i = 0; i < m.length; i++) {
    while (m[i].length < cols) m[i].push('')
  }
  return m
}

function onCellBlur(r, c, e) {
  const text = e.target.textContent
  const cur = matrix.value[r]?.[c] ?? ''
  if (text === cur || (text === '∅' && cur === '')) return
  const m = clone(matrix.value)
  ensureSize(m, r + 1, c + 1)
  m[r][c] = text === '∅' ? '' : text
  matrix.value = m
}

function onHeaderBlur(c, e) {
  const text = e.target.textContent
  const m = clone(matrix.value)
  if (!m[0]) m[0] = []
  ensureSize(m, Math.max(1, m.length), c + 1)
  const clean = TC.sanitizeName(text, '列' + (c + 1))
  m[0][c] = clean
  e.target.textContent = clean
  matrix.value = m
}

function addRow() {
  const m = clone(matrix.value)
  const cols = colCount.value || 1
  m.push(Array(cols).fill(''))
  matrix.value = m
  emit('structure', 'addrow')
}

function addCol() {
  const m = clone(matrix.value)
  if (!m.length) m.push([''])
  m.forEach(r => r.push(''))
  matrix.value = m
  emit('structure', 'addcol')
}

function delRow(r) {
  const m = clone(matrix.value)
  m.splice(r, 1)
  matrix.value = m
  emit('structure', 'delrow')
}

function delCol(c) {
  const m = clone(matrix.value).map(r => { const nr = [...r]; nr.splice(c, 1); return nr })
  matrix.value = m
  emit('structure', 'delcol')
}

function onPaste(r, c, e) {
  const text = (e.clipboardData || window.clipboardData).getData('text/plain')
  if (!text || !text.trim()) return
  e.preventDefault()
  const block = TC.parseDelimited(text, TC.detectDelimiter(text))
  const needC = Math.max(...block.map(row => row.length), 0) + c
  const m = clone(matrix.value)
  ensureSize(m, r + block.length, needC)
  for (let rr = 0; rr < block.length; rr++) {
    for (let cc = 0; cc < block[rr].length; cc++) {
      m[r + rr][c + cc] = TC.normalizeCell(block[rr][cc])
    }
  }
  matrix.value = m
  emit('structure', 'paste')
}

function tdLabel(info) {
  const map = { int: 'INT', bigint: 'BIGINT', date: 'DATE', datetime: 'DT', bool: 'BOOL', text: 'TEXT' }
  if (info.kind === 'decimal') return `DEC(${info.p},${info.s})`
  if (map[info.kind]) return map[info.kind]
  return `VARCHAR(${info.len})`
}

const renderedData = computed(() => {
  const list = []
  for (let i = 0; i < renderCount.value; i++) {
    list.push({
      abs: dataStart.value + i,
      idx: i,
      cells: matrix.value[dataStart.value + i] || []
    })
  }
  return list
})

function isEmpty(v) { return String(v ?? '').trim() === '' }
</script>

<template>
  <div v-if="!matrix.length" class="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
    暂无数据
  </div>
  <div v-else>
    <div class="grid-wrap">
      <table class="grid-table mono">
        <thead>
          <tr>
            <th class="rownum">#</th>
            <th
              v-for="(name, c) in colNames" :key="'h' + c"
              :data-col="c"
              :title="'点击 ✕ 删除整列；' + (props.hasHeader ? '列名可直接编辑' : '勾选「首行为列名」后可编辑')"
            >
              <button class="coldel" title="删除此列" @click.stop="delCol(c)">✕</button>
              <div class="th-content">
                <span
                  :contenteditable="props.hasHeader"
                  spellcheck="false"
                  class="colname"
                  @blur="onHeaderBlur(c, $event)"
                >{{ name }}</span>
                <span class="type-badge" :title="TC.typeDDL('mysql', colInfo[c])">{{ tdLabel(colInfo[c]) }}</span>
              </div>
            </th>
            <th class="addcell" @click="addCol">＋列</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in renderedData" :key="row.abs"
          >
            <td class="rownum">
              <button class="rowdel" title="删除此行" @click="delRow(row.abs)">✕</button>
              {{ row.idx + 1 }}
            </td>
            <td
              v-for="(v, c) in row.cells" :key="'c' + c"
              contenteditable="true"
              spellcheck="false"
              :data-row="row.abs"
              :data-col="c"
              :title="isEmpty(v) ? '' : String(v)"
              :class="isEmpty(v) ? 'cell-empty' : ''"
              @blur="onCellBlur(row.abs, c, $event)"
              @paste="onPaste(row.abs, c, $event)"
            >{{ isEmpty(v) ? '∅' : v }}</td>
            <td v-for="c in Math.max(0, colCount - row.cells.length)" :key="'pad' + c" />
          </tr>
          <tr>
            <td class="addcell" :colspan="colCount + 2" @click="addRow">＋ 行</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="note" class="text-xs text-muted-foreground mt-1.5">{{ note }}</div>
  </div>
</template>
