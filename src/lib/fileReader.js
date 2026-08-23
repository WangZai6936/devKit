import * as XLSX from 'xlsx'
import TC from './tableCore'

export function readFileToMatrix(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  if (['xlsx', 'xls', 'ods'].includes(ext)) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        try {
          const wb = XLSX.read(new Uint8Array(reader.result), { type: 'array', cellDates: true })
          const ws = wb.Sheets[wb.SheetNames[0]]
          const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' })
          resolve(matrix.map(row => row.map(TC.normalizeCell)))
        } catch (err) { reject(err) }
      }
      reader.onerror = () => reject(new Error('文件读取失败'))
      reader.readAsArrayBuffer(file)
    })
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(TC.parseDelimited(reader.result, TC.detectDelimiter(reader.result)))
    reader.onerror = () => reject(new Error('文件读取失败'))
    reader.readAsText(file, 'utf-8')
  })
}
