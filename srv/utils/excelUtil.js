const XLSX = require('xlsx');

// "Plan Date", "plan_date", "PLANDATE" -> "plandate"
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

// Fields that can be filled from Excel (skips associations, calculated, managed fields)
function importableElements(entity) {
  const result = {};
  for (const [name, el] of Object.entries(entity.elements)) {
    if (el.isAssociation || el.virtual || el.value) continue;
    if (el['@cds.on.insert'] || el['@cds.on.update']) continue;   // createdAt, modifiedBy...
    result[name] = el;
  }
  return result;
}

function coerce(value, el) {
  if (value === null || value === undefined || value === '') return null;
  switch (el.type) {
    case 'cds.Integer': case 'cds.Int16': case 'cds.Int32': case 'cds.Int64': {
      const n = Number(value);
      if (!Number.isInteger(n)) throw new Error(`"${value}" is not a whole number`);
      return n;
    }
    case 'cds.Decimal': case 'cds.Double': {
      const n = Number(value);
      if (Number.isNaN(n)) throw new Error(`"${value}" is not a number`);
      return n;
    }
    case 'cds.Boolean':
      return ['true', 'yes', 'y', '1', 'x'].includes(String(value).trim().toLowerCase());
    case 'cds.Date': {
      const d = value instanceof Date ? value : new Date(value);
      if (isNaN(d)) throw new Error(`"${value}" is not a valid date`);
      return d.toISOString().slice(0, 10);
    }
    case 'cds.DateTime': case 'cds.Timestamp': {
      const d = value instanceof Date ? value : new Date(value);
      if (isNaN(d)) throw new Error(`"${value}" is not a valid date/time`);
      return d.toISOString();
    }
    default:
      return String(value).trim();
  }
}

/**
 * @param {Buffer} buffer      Excel file content
 * @param {object} entity      CDS entity definition (service.entities.X)
 * @param {object} [opts]      { sheet, columns: { 'Excel Header': 'field' } }
 * @returns {{ rows: object[], errors: string[] }}
 */
function extract(buffer, entity, { columns = {} } = {}) {
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];          // always the first sheet
  const raw = XLSX.utils.sheet_to_json(ws, { defval: null });
  const elements = importableElements(entity);

  // Header -> field lookup (explicit aliases win, then case-insensitive name match)
  const byNorm = Object.fromEntries(Object.keys(elements).map(n => [norm(n), n]));
  const aliases = Object.fromEntries(Object.entries(columns).map(([h, f]) => [norm(h), f]));
  const fieldFor = header => aliases[norm(header)] || byNorm[norm(header)];

  const rows = [], errors = [];

  raw.forEach((excelRow, i) => {
    const rowNo = i + 2;                       // +1 header, +1 for 1-based
    const out = {};
    for (const [header, value] of Object.entries(excelRow)) {
      const field = fieldFor(header);
      if (!field || !elements[field]) continue;          // ignore unknown columns
      try { out[field] = coerce(value, elements[field]); }
      catch (e) { errors.push(`Row ${rowNo}, "${header}": ${e.message}`); }
    }
    // Required (@mandatory or "not null") check
    for (const [name, el] of Object.entries(elements)) {
      const required = el['@mandatory'] || el.notNull;
      if (required && !el.key && (out[name] === null || out[name] === undefined))
        errors.push(`Row ${rowNo}: "${name}" is required`);
    }
    if (Object.values(out).some(v => v !== null)) rows.push(out);   // skip blank rows
  });

  return { rows, errors };
}

module.exports = { extract };