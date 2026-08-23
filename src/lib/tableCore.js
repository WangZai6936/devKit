/*
 * table-core —— 表格类 SQL 工具的共享纯逻辑库
 * 纯函数、零 DOM；从 DevKit UMD 版本移植为 ESM
 */

const DIALECTS = {
  mysql: {
    label: 'MySQL',
    quoteId: (id) => '`' + id + '`',
    escStr: (v) => v.replace(/\\/g, '\\\\').replace(/'/g, "\\'"),
    boolLit: (b) => (b ? '1' : '0'),
    dropStmt: (t) => 'DROP TABLE IF EXISTS ' + t + ';',
    types: {
      int: 'INT', bigint: 'BIGINT',
      decimal: (p, s) => 'DECIMAL(' + p + ',' + s + ')',
      date: 'DATE', datetime: 'DATETIME', bool: 'TINYINT(1)',
      varchar: (n) => 'VARCHAR(' + n + ')', text: 'TEXT'
    },
    multiRowInsert: true,
    txn: { begin: 'START TRANSACTION;', commit: 'COMMIT;' }
  },
  postgresql: {
    label: 'PostgreSQL',
    quoteId: (id) => '"' + id + '"',
    escStr: (v) => v.replace(/'/g, "''"),
    boolLit: (b) => (b ? 'TRUE' : 'FALSE'),
    dropStmt: (t) => 'DROP TABLE IF EXISTS ' + t + ';',
    types: {
      int: 'INTEGER', bigint: 'BIGINT',
      decimal: (p, s) => 'NUMERIC(' + p + ',' + s + ')',
      date: 'DATE', datetime: 'TIMESTAMP', bool: 'BOOLEAN',
      varchar: (n) => 'VARCHAR(' + n + ')', text: 'TEXT'
    },
    multiRowInsert: true,
    txn: { begin: 'BEGIN TRANSACTION;', commit: 'COMMIT;' }
  },
  sqlserver: {
    label: 'SQL Server',
    quoteId: (id) => '[' + id + ']',
    escStr: (v) => v.replace(/'/g, "''"),
    boolLit: (b) => (b ? '1' : '0'),
    dropStmt: (t) => "IF OBJECT_ID(N'" + t + "', N'U') IS NOT NULL DROP TABLE " + t + ';',
    types: {
      int: 'INT', bigint: 'BIGINT',
      decimal: (p, s) => 'DECIMAL(' + p + ',' + s + ')',
      date: 'DATE', datetime: 'DATETIME2', bool: 'BIT',
      varchar: (n) => 'NVARCHAR(' + n + ')', text: 'NVARCHAR(MAX)'
    },
    multiRowInsert: true,
    txn: { begin: 'BEGIN TRANSACTION;', commit: 'COMMIT;' }
  },
  oracle: {
    label: 'Oracle',
    quoteId: (id) => '"' + id + '"',
    escStr: (v) => v.replace(/'/g, "''"),
    boolLit: (b) => (b ? '1' : '0'),
    dropStmt: (t) => ['BEGIN',
      "  EXECUTE IMMEDIATE 'DROP TABLE " + t + "';",
      'EXCEPTION',
      '  WHEN OTHERS THEN',
      '    IF SQLCODE != -942 THEN RAISE; END IF;',
      'END;',
      '/'].join('\n'),
    types: {
      int: 'NUMBER(10)', bigint: 'NUMBER(19)',
      decimal: (p, s) => 'NUMBER(' + p + ',' + s + ')',
      date: 'DATE', datetime: 'TIMESTAMP', bool: 'NUMBER(1)',
      varchar: (n) => 'VARCHAR2(' + n + ')', text: 'CLOB'
    },
    multiRowInsert: false,
    txn: { begin: '', commit: 'COMMIT;' }
  },
  sqlite: {
    label: 'SQLite',
    quoteId: (id) => '"' + id + '"',
    escStr: (v) => v.replace(/'/g, "''"),
    boolLit: (b) => (b ? '1' : '0'),
    dropStmt: (t) => 'DROP TABLE IF EXISTS ' + t + ';',
    types: {
      int: 'INTEGER', bigint: 'INTEGER',
      decimal: () => 'REAL',
      date: 'TEXT', datetime: 'TEXT', bool: 'INTEGER',
      varchar: () => 'TEXT', text: 'TEXT'
    },
    multiRowInsert: true,
    txn: { begin: 'BEGIN TRANSACTION;', commit: 'COMMIT;' }
  }
};

function detectDelimiter(text) {
  const candidates = ['\t', ',', ';', '|'];
  const lines = text.split(/\r\n|\r|\n/).filter((l) => l.trim() !== '').slice(0, 5);
  let best = '\t', bestScore = -1;
  candidates.forEach((d) => {
    let score = 0;
    lines.forEach((line) => {
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { inQ = !inQ; }
        else if (ch === d && !inQ) { score++; }
      }
    });
    if (score > bestScore) { bestScore = score; best = d; }
  });
  return bestScore > 0 ? best : '\t';
}

function parseDelimited(text, delim) {
  const rows = [];
  let row = [];
  let field = '', i = 0, inQ = false;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQ = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    if (ch === '"') { inQ = true; i++; continue; }
    if (ch === delim) { row.push(field); field = ''; i++; continue; }
    if (ch === '\r') { if (text[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    field += ch; i++;
  }
  row.push(field); rows.push(row);
  while (rows.length && rows[rows.length - 1].every((c) => c.trim() === '')) rows.pop();
  return rows;
}

function sanitizeName(raw, fallback) {
  const s = String(raw == null ? '' : raw)
    .replace(/[`"'\[\];]/g, '')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '');
  return s === '' ? fallback : s;
}

function buildColumnNames(headerRow, colCount, hasHeader) {
  const names = [], seen = {};
  for (let c = 0; c < colCount; c++) {
    let name = hasHeader ? sanitizeName(headerRow ? headerRow[c] : '', '列' + (c + 1)) : 'col_' + (c + 1);
    const base = name; let k = 2;
    while (seen[name.toLowerCase()]) { name = base + '_' + k; k++; }
    seen[name.toLowerCase()] = true;
    names.push(name);
  }
  return names;
}

function pad2(x) { return (x < 10 ? '0' : '') + x; }
function fmtDate(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

function normalizeCell(v) {
  if (v == null) return '';
  if (v instanceof Date && !isNaN(v.getTime())) {
    const hasTime = v.getHours() || v.getMinutes() || v.getSeconds() || v.getMilliseconds();
    return hasTime
      ? fmtDate(v) + ' ' + pad2(v.getHours()) + ':' + pad2(v.getMinutes()) + ':' + pad2(v.getSeconds())
      : fmtDate(v);
  }
  return String(v);
}

const RE_INT = /^[+-]?\d+$/;
const RE_DEC = /^[+-]?(\d+(\.\d+)?|\.\d+)$/;
const RE_DATE = /^\d{4}-\d{2}-\d{2}$/;
const RE_DATETIME = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?$/;
const RE_BOOL = /^(true|false)$/i;
const LEN_BUCKETS = [32, 64, 128, 255, 512, 1000];

function inferColumn(cells) {
  const vals = [];
  for (let i = 0; i < cells.length; i++) {
    const v = normalizeCell(cells[i]).trim();
    if (v !== '') vals.push(v);
  }
  if (vals.length === 0) return { kind: 'varchar', len: 255 };

  const all = (re) => vals.every((v) => re.test(v));

  if (all(RE_INT)) {
    let big = false;
    for (let k = 0; k < vals.length; k++) {
      const num = Number(vals[k]);
      if (num > 2147483647 || num < -2147483648) { big = true; break; }
    }
    return { kind: big ? 'bigint' : 'int' };
  }
  if (all(RE_DEC)) {
    let intLen = 1, scale = 0;
    for (let m = 0; m < vals.length; m++) {
      const parts = vals[m].replace(/^[+-]/, '').split('.');
      intLen = Math.max(intLen, parts[0].length);
      scale = Math.max(scale, parts[1] ? parts[1].length : 0);
    }
    const p = Math.min(38, Math.max(intLen + scale, scale + 1));
    return { kind: 'decimal', p, s: scale };
  }
  if (all(RE_BOOL)) return { kind: 'bool' };
  if (all(RE_DATETIME)) return { kind: 'datetime' };
  if (all(RE_DATE)) return { kind: 'date' };

  let maxLen = 0;
  for (let q = 0; q < vals.length; q++) maxLen = Math.max(maxLen, vals[q].length);
  for (let b = 0; b < LEN_BUCKETS.length; b++) {
    if (maxLen <= LEN_BUCKETS[b]) return { kind: 'varchar', len: LEN_BUCKETS[b] };
  }
  return { kind: 'text' };
}

function typeDDL(dialect, info) {
  const t = DIALECTS[dialect].types;
  switch (info.kind) {
    case 'int': return t.int;
    case 'bigint': return t.bigint;
    case 'decimal': return t.decimal(info.p, info.s);
    case 'bool': return t.bool;
    case 'datetime': return t.datetime;
    case 'date': return t.date;
    case 'varchar': return t.varchar(info.len);
    default: return t.text;
  }
}

function toLiteral(dialect, kind, raw, emptyAs) {
  const v = normalizeCell(raw);
  if (v.trim() === '') return emptyAs;
  switch (kind) {
    case 'int': case 'bigint': case 'decimal':
      if (RE_INT.test(v) || RE_DEC.test(v)) return String(Number(v));
      return "'" + DIALECTS[dialect].escStr(v) + "'";
    case 'bool':
      if (RE_BOOL.test(v.trim())) return DIALECTS[dialect].boolLit(v.trim().toLowerCase() === 'true');
      return "'" + DIALECTS[dialect].escStr(v) + "'";
    case 'date':
      if (RE_DATE.test(v)) return "'" + v + "'";
      if (RE_DATETIME.test(v)) return "'" + v.split(/[ T]/)[0] + "'";
      return "'" + DIALECTS[dialect].escStr(v) + "'";
    case 'datetime':
      if (RE_DATE.test(v)) return "'" + v + " 00:00:00'";
      if (RE_DATETIME.test(v)) return "'" + v.replace('T', ' ') + "'";
      return "'" + DIALECTS[dialect].escStr(v) + "'";
    default:
      return "'" + DIALECTS[dialect].escStr(v) + "'";
  }
}

function analyze(matrix, hasHeader) {
  let rows = (matrix || []).filter((r) => r && r.some((c) => normalizeCell(c).trim() !== ''));
  if (!rows.length) return null;

  let colCount = 0;
  rows.forEach((r) => { colCount = Math.max(colCount, r.length); });
  rows = rows.map((r) => {
    const out = r.slice();
    while (out.length < colCount) out.push('');
    return out;
  });

  const dataRows = hasHeader ? rows.slice(1) : rows;
  if (!dataRows.length) return null;

  const colNames = buildColumnNames(hasHeader ? rows[0] : null, colCount, hasHeader);
  const colInfo = [];
  for (let c = 0; c < colCount; c++) {
    colInfo.push(inferColumn(dataRows.map((r) => r[c])));
  }
  return { dataRows, colCount, colNames, colInfo };
}

function quotedTable(dialect, tableName) {
  return DIALECTS[dialect].quoteId(sanitizeName(tableName || 'my_table', 'my_table'));
}

function genDDL(a, opts) {
  const d = DIALECTS[opts.dialect];
  const qTable = quotedTable(opts.dialect, opts.tableName);
  const lines = [];
  if (opts.drop) lines.push(d.dropStmt(qTable));
  if (opts.create) {
    const defs = a.colNames.map(d.quoteId).map((qc, i) => {
      return '  ' + qc + ' ' + typeDDL(opts.dialect, a.colInfo[i]);
    });
    lines.push('CREATE TABLE ' + qTable + ' (\n' + defs.join(',\n') + '\n);');
  }
  return lines;
}

function genInserts(a, opts) {
  const d = DIALECTS[opts.dialect];
  const qTable = quotedTable(opts.dialect, opts.tableName);
  const qCols = a.colNames.map(d.quoteId);
  const emptyAs = opts.nullPolicy === 'empty' ? "''" : 'NULL';
  const batch = d.multiRowInsert ? (opts.batch > 0 ? opts.batch : Infinity) : 1;
  const head = 'INSERT INTO ' + qTable + (opts.includeColNames ? ' (' + qCols.join(', ') + ')' : '') + '\n  VALUES\n';
  const lines = [];
  let count = 0;

  for (let start = 0; start < a.dataRows.length; start += batch) {
    const tuples = [];
    for (let r = start; r < Math.min(start + batch, a.dataRows.length); r++) {
      const vals = [];
      for (let c = 0; c < a.colCount; c++) {
        let cell = a.dataRows[r][c];
        if (opts.trim && typeof cell === 'string') cell = cell.trim();
        vals.push(toLiteral(opts.dialect, a.colInfo[c].kind, cell, emptyAs));
      }
      tuples.push('  (' + vals.join(', ') + ')');
    }
    lines.push(head + tuples.join(',\n') + ';');
    count++;
  }
  return { lines, count };
}

function genUpdates(a, opts) {
  const d = DIALECTS[opts.dialect];
  const qTable = quotedTable(opts.dialect, opts.tableName);
  const qCols = a.colNames.map(d.quoteId);
  const warnings = [];

  let keyIdxs;
  if (Array.isArray(opts.keyCols) && opts.keyCols.length) {
    keyIdxs = opts.keyCols.filter((k) => typeof k === 'number' && k >= 0 && k < a.colCount);
  } else if (typeof opts.keyCol === 'number' && opts.keyCol >= 0 && opts.keyCol < a.colCount) {
    keyIdxs = [opts.keyCol];
  } else {
    keyIdxs = [];
  }

  if (!keyIdxs.length) {
    warnings.push('未指定有效的条件列（WHERE），已跳过 UPDATE 部分。请至少选择一个条件列。');
    return { lines: [], count: 0, skippedRows: 0, emptyKeys: 0, warnings };
  }
  if (a.colCount <= keyIdxs.length) {
    warnings.push('条件列数量不少于总列数，UPDATE 没有 SET 目标列，已跳过。');
    return { lines: [], count: 0, skippedRows: 0, emptyKeys: 0, warnings };
  }

  const mode = opts.emptyMode || 'skip';
  const emptyAs = mode === 'empty' ? "''" : 'NULL';
  const keySet = {};
  keyIdxs.forEach((k) => { keySet[k] = true; });
  const setIdx = [];
  for (let s = 0; s < a.colCount; s++) if (!keySet[s]) setIdx.push(s);

  const lines = [];
  let count = 0, skippedRows = 0, emptyKeys = 0;

  for (let r = 0; r < a.dataRows.length; r++) {
    const row = a.dataRows[r];
    const lit = (idx) => {
      let cell = row[idx];
      if (opts.trim && typeof cell === 'string') cell = cell.trim();
      return toLiteral(opts.dialect, a.colInfo[idx].kind, cell, emptyAs);
    };

    const sets = [];
    for (let si = 0; si < setIdx.length; si++) {
      const idx = setIdx[si];
      if (mode === 'skip' && String(normalizeCell(row[idx])).trim() === '') continue;
      sets.push(qCols[idx] + ' = ' + lit(idx));
    }

    let anyKeyEmpty = false;
    for (let ki = 0; ki < keyIdxs.length; ki++) {
      if (String(normalizeCell(row[keyIdxs[ki]])).trim() === '') { anyKeyEmpty = true; break; }
    }
    if (anyKeyEmpty) emptyKeys++;

    if (sets.length === 0) { skippedRows++; continue; }

    const whereParts = [];
    for (let w = 0; w < keyIdxs.length; w++) {
      whereParts.push(qCols[keyIdxs[w]] + ' = ' + lit(keyIdxs[w]));
    }
    lines.push('UPDATE ' + qTable +
      '\n  SET ' + sets.join(',\n      ') +
      '\n  WHERE ' + whereParts.join(' AND ') + ';');
    count++;
  }

  if (skippedRows > 0) {
    warnings.push(skippedRows + ' 行的可更新列全为空，已跳过（可在「空单元格」策略中改为写 NULL）。');
  }
  if (emptyKeys > 0) {
    warnings.push(emptyKeys + ' 行的条件列存在空值，对应语句将匹配不到任何数据。');
  }

  if (opts.txn && lines.length) {
    const wrapped = [];
    if (d.txn.begin) wrapped.push(d.txn.begin);
    wrapped.push(...lines);
    wrapped.push(d.txn.commit);
    lines.length = 0;
    lines.push(wrapped.join('\n'));
  }

  return { lines, count, skippedRows, emptyKeys, warnings };
}

function compose(blocks) {
  const present = blocks.filter((b) => b.lines && b.lines.length);
  if (present.length >= 2) {
    return present.map((b) => '-- ═══ ' + b.title + ' ═══\n' + b.lines.join('\n\n')).join('\n\n');
  }
  if (present.length === 1) return present[0].lines.join('\n\n');
  return '';
}

function fmtKB(n) { return (n / 1024).toFixed(1) + ' KB'; }

export default {
  DIALECTS,
  detectDelimiter,
  parseDelimited,
  sanitizeName,
  buildColumnNames,
  normalizeCell,
  inferColumn,
  typeDDL,
  toLiteral,
  analyze,
  genDDL,
  genInserts,
  genUpdates,
  compose,
  fmtKB
};
