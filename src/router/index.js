import { createRouter, createWebHashHistory } from 'vue-router'
import Index from '@/views/Index.vue'
import ExcelToInsert from '@/views/ExcelToInsert.vue'
import ExcelToUpdate from '@/views/ExcelToUpdate.vue'

const routes = [
  { path: '/', component: Index },
  { path: '/excel-to-insert', component: ExcelToInsert },
  { path: '/excel-to-update', component: ExcelToUpdate },
]

export default createRouter({
  history: createWebHashHistory(),
  routes
})
