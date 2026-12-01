const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const pool = require('./db');

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 5000);
const requestLogs = [];

app.use(cors());
app.use(express.json());

app.use((req, res, next) => {
  // Do not log the endpoint that retrieves the logs themselves.
  if (req.path === '/api/logs') {
    return next();
  }

  const started = Date.now();
  const requestId = req.get('x-request-id') || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  res.on('finish', () => {
    const entry = {
      requestId,
      timestamp: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Date.now() - started,
      userAgent: req.get('user-agent') || 'unknown',
      requestSummary: summarizeRequest(req)
    };

    requestLogs.unshift(entry);

    console.log(
      `[${entry.timestamp}] ${entry.method} ${entry.path} -> ${entry.status} (${entry.durationMs}ms)`
    );
  });

  next();
});

const baseFrom = `
  FROM employees e
  JOIN employee_personal p ON p.employee_id = e.employee_id
  JOIN employee_employment em ON em.employee_id = e.employee_id
`;

const fullEmployeeSelect = `
  SELECT
    e.employee_id,
    e.employee_code,
    e.status,
    e.created_at,
    e.updated_at,
    p.full_name,
    p.email,
    p.phone,
    p.date_of_birth,
    p.gender,
    p.address,
    p.city,
    p.country,
    p.emergency_contact,
    p.emergency_phone,
    em.department,
    em.role,
    em.level,
    em.salary,
    em.employment_type,
    em.date_joined,
    em.work_location
  ${baseFrom}
`;

const customColumns = {
  employee_id: { label: 'Employee ID', source: 'Employees', sql: 'e.employee_id', type: 'number' },
  employee_code: { label: 'Employee Code', source: 'Employees', sql: 'e.employee_code', type: 'text' },
  status: { label: 'Status', source: 'Employees', sql: 'e.status', type: 'text' },
  created_at: { label: 'Created At', source: 'Employees', sql: 'e.created_at', type: 'date' },
  updated_at: { label: 'Updated At', source: 'Employees', sql: 'e.updated_at', type: 'date' },
  full_name: { label: 'Name', source: 'Personal', sql: 'p.full_name', type: 'text' },
  email: { label: 'Email', source: 'Personal', sql: 'p.email', type: 'text' },
  phone: { label: 'Phone', source: 'Personal', sql: 'p.phone', type: 'text' },
  date_of_birth: { label: 'Date of Birth', source: 'Personal', sql: 'p.date_of_birth', type: 'date' },
  gender: { label: 'Gender', source: 'Personal', sql: 'p.gender', type: 'text' },
  address: { label: 'Address', source: 'Personal', sql: 'p.address', type: 'text' },
  city: { label: 'City', source: 'Personal', sql: 'p.city', type: 'text' },
  country: { label: 'Country', source: 'Personal', sql: 'p.country', type: 'text' },
  emergency_contact: { label: 'Emergency Contact', source: 'Personal', sql: 'p.emergency_contact', type: 'text' },
  emergency_phone: { label: 'Emergency Phone', source: 'Personal', sql: 'p.emergency_phone', type: 'text' },
  department: { label: 'Department', source: 'Employment', sql: 'em.department', type: 'text' },
  role: { label: 'Role', source: 'Employment', sql: 'em.role', type: 'text' },
  level: { label: 'Level', source: 'Employment', sql: 'em.level', type: 'text' },
  salary: { label: 'Salary', source: 'Employment', sql: 'em.salary', type: 'number' },
  employment_type: { label: 'Employment Type', source: 'Employment', sql: 'em.employment_type', type: 'text' },
  date_joined: { label: 'Date Joined', source: 'Employment', sql: 'em.date_joined', type: 'date' },
  work_location: { label: 'Work Location', source: 'Employment', sql: 'em.work_location', type: 'text' }
};

function summarizeRequest(req) {
  if (req.path === '/api/database/custom' && req.body && Array.isArray(req.body.columns)) {
    return `columns=${req.body.columns.length}; filters=${Array.isArray(req.body.filters) ? req.body.filters.length : 0}; sort=${req.body.sortBy || ''} ${req.body.direction || ''}`;
  }
  const employeePath = req.path.match(/^\/api\/employees\/(\d+)$/);
  if (employeePath) return `employeeId=${employeePath[1]}`;
  if (req.path === '/api/employees' && req.method === 'POST') return 'employeeId=' + String(req.body?.employee_id ?? '');
  return null;
}

function errorResponse(res, error, fallback) {
  console.error(error);
  return res.status(500).json({ message: fallback });
}

function getValidId(rawId) {
  const id = Number(rawId);
  return Number.isInteger(id) && id >= 1 ? id : null;
}

function validateEmployeeBody(body, res) {
  const required = ['name', 'email', 'phone', 'department', 'role', 'level', 'salary', 'employment_type', 'date_joined'];
  if (required.some((field) => body[field] === undefined || String(body[field]).trim() === '')) {
    res.status(400).json({ message: 'Name, email, phone, department, role, level, salary, employment type and date joined are required.' });
    return null;
  }

  const name = String(body.name).trim();
  const email = String(body.email).trim().toLowerCase();
  const phone = String(body.phone).trim();
  const emergencyPhone = body.emergency_phone ? String(body.emergency_phone).trim() : null;
  const gender = body.gender ? String(body.gender).trim() : null;
  const department = String(body.department).trim();
  const role = String(body.role).trim();
  const level = String(body.level).trim();
  const employmentType = String(body.employment_type).trim();
  const dateJoined = String(body.date_joined).trim();
  const dateOfBirth = body.date_of_birth ? String(body.date_of_birth).trim() : null;
  const salaryText = String(body.salary).trim();
  const salary = Number(salaryText);

  if (!/^[\p{L}][\p{L}.' -]{1,119}$/u.test(name)) {
    res.status(400).json({ message: 'Full name may contain letters, spaces, apostrophes, periods and hyphens only.' });
    return null;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180) {
    res.status(400).json({ message: 'Email address format is invalid.' });
    return null;
  }

  if (!/^\d{8}$/.test(phone)) {
    res.status(400).json({ message: 'Phone number must contain exactly 8 digits with no country code or separators.' });
    return null;
  }

  if (emergencyPhone !== null && !/^\d{8}$/.test(emergencyPhone)) {
    res.status(400).json({ message: 'Emergency phone must contain exactly 8 digits with no country code or separators.' });
    return null;
  }

  if (gender !== null && !['Male', 'Female'].includes(gender)) {
    res.status(400).json({ message: 'Gender must be Male or Female.' });
    return null;
  }

  if (!/^[\p{L}][\p{L}.' -]{1,99}$/u.test(department)) {
    res.status(400).json({ message: 'Department contains unsupported characters or is too long.' });
    return null;
  }

  if (!/^[\p{L}0-9][\p{L}0-9&' .()\/-]{1,99}$/u.test(role)) {
    res.status(400).json({ message: 'Role contains unsupported characters or is too long.' });
    return null;
  }

  if (!['Junior', 'Mid', 'Senior', 'Lead', 'Executive'].includes(level)) {
    res.status(400).json({ message: 'Level must be Junior, Mid, Senior, Lead or Executive.' });
    return null;
  }

  if (!['Full Time', 'Part Time', 'Remote', 'Intern'].includes(employmentType)) {
    res.status(400).json({ message: 'Employment type must be Full Time, Part Time, Remote or Intern.' });
    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateJoined) || Number.isNaN(Date.parse(dateJoined))) {
    res.status(400).json({ message: 'Date joined must use YYYY-MM-DD format.' });
    return null;
  }

  if (dateOfBirth && (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || Number.isNaN(Date.parse(dateOfBirth)))) {
    res.status(400).json({ message: 'Date of birth must use YYYY-MM-DD format.' });
    return null;
  }

  if (!/^\d+(?:\.\d{1,2})?$/.test(salaryText) || Number.isNaN(salary) || salary < 0 || salary > 9999999999.99) {
    res.status(400).json({ message: 'Salary must be a non-negative number with up to 2 decimal places.' });
    return null;
  }

  const address = body.address ? String(body.address).trim() : null;
  const city = body.city ? String(body.city).trim() : null;
  const country = body.country ? String(body.country).trim() : null;
  const emergencyContact = body.emergency_contact ? String(body.emergency_contact).trim() : null;
  const workLocation = body.work_location ? String(body.work_location).trim() : null;

  if (address && address.length > 255) {
    res.status(400).json({ message: 'Address must be 255 characters or fewer.' });
    return null;
  }
  if (city && (!/^[\p{L}][\p{L}.' -]{1,99}$/u.test(city))) {
    res.status(400).json({ message: 'City contains unsupported characters or is too long.' });
    return null;
  }
  if (country && country.length > 100) {
    res.status(400).json({ message: 'Country must be 100 characters or fewer.' });
    return null;
  }
  if (emergencyContact && !/^[\p{L}][\p{L}.' -]{1,119}$/u.test(emergencyContact)) {
    res.status(400).json({ message: 'Emergency contact contains unsupported characters or is too long.' });
    return null;
  }
  if (workLocation && workLocation.length > 120) {
    res.status(400).json({ message: 'Work location must be 120 characters or fewer.' });
    return null;
  }

  const status = ['Active', 'On Leave', 'Inactive'].includes(body.status) ? body.status : 'Active';

  return {
    name,
    email,
    phone,
    dateOfBirth,
    gender,
    address,
    city,
    country,
    emergencyContact,
    emergencyPhone,
    department,
    role,
    level,
    salary,
    employmentType,
    dateJoined,
    workLocation,
    status
  };
}

async function getEmployeeById(id) {
  const [rows] = await pool.query(`${fullEmployeeSelect} WHERE e.employee_id = ?`, [id]);
  return rows[0] || null;
}

app.get('/', (req, res) => res.json({ message: 'Employee CRUD API is running.', health: '/api/health' }));

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ message: 'API and MySQL are connected.' });
  } catch (error) {
    errorResponse(res, error, 'Database connection failed.');
  }
});

app.get('/api/logs', (req, res) => res.json(requestLogs));

app.get('/api/database/columns', (req, res) => {
  res.json(Object.entries(customColumns).map(([key, value]) => ({ key, ...value })));
});

app.get('/api/database/live', async (req, res) => {
  try {
    const [rows] = await pool.query(`${fullEmployeeSelect} ORDER BY e.employee_id ASC`);
    res.json(rows);
  } catch (error) {
    errorResponse(res, error, 'Failed to retrieve the live MySQL view.');
  }
});

const allowedFilterOperators = {
  text: new Set(['=', '!=', 'contains', 'not_contains', 'starts_with', 'ends_with', 'in', 'not_in', 'between', 'is_empty', 'is_not_empty']),
  number: new Set(['=', '!=', '>', '<', '>=', '<=', 'in', 'not_in', 'between', 'is_empty', 'is_not_empty']),
  date: new Set(['=', '!=', '>', '<', '>=', '<=', 'in', 'not_in', 'between', 'is_empty', 'is_not_empty'])
};

function normalizeFilterValue(column, operator, value, label) {
  if (['is_empty', 'is_not_empty'].includes(operator)) return null;
  const listOps = ['in', 'not_in'];
  const between = operator === 'between';

  if (listOps.includes(operator)) {
    const raw = Array.isArray(value) ? value : String(value ?? '').split(',').map((v) => v.trim()).filter(Boolean);
    if (!raw.length) throw new Error(`${label} requires at least one value.`);
    if (column.type === 'number') {
      const values = raw.map(Number);
      if (values.some((v) => Number.isNaN(v))) throw new Error(`${label} requires numeric values.`);
      return values;
    }
    if (column.type === 'date') {
      if (raw.some((v) => !/^\d{4}-\d{2}-\d{2}$/.test(String(v)))) throw new Error(`${label} requires dates in YYYY-MM-DD format.`);
      return raw.map(String);
    }
    return raw.map(String).filter((v) => v.trim());
  }

  if (between) {
    const raw = Array.isArray(value) ? value : [value?.from, value?.to];
    if (raw.length < 2 || raw[0] === undefined || raw[1] === undefined || String(raw[0]).trim() === '' || String(raw[1]).trim() === '') {
      throw new Error(`${label} requires both a minimum and maximum value.`);
    }
    if (column.type === 'number') {
      const values = raw.map(Number);
      if (values.some((v) => Number.isNaN(v))) throw new Error(`${label} requires numeric values.`);
      return values;
    }
    if (column.type === 'date') {
      if (raw.some((v) => !/^\d{4}-\d{2}-\d{2}$/.test(String(v)))) throw new Error(`${label} requires dates in YYYY-MM-DD format.`);
      return raw.map(String);
    }
    return raw.map(String);
  }

  let normalized = value;
  if (column.type === 'number') {
    normalized = Number(value);
    if (Number.isNaN(normalized)) throw new Error(`${label} requires a numeric filter value.`);
  } else if (column.type === 'date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) throw new Error(`${label} requires a date in YYYY-MM-DD format.`);
    normalized = String(value);
  } else {
    normalized = String(value ?? '');
    if (!normalized.trim()) throw new Error(`${label} requires a filter value.`);
  }
  return normalized;
}

function buildConditionSql(filter, indexLabel = 'Filter') {
  if (!filter || typeof filter !== 'object') throw new Error(`${indexLabel} is invalid.`);
  const columnKey = String(filter.column || '');
  const column = customColumns[columnKey];
  if (!column) throw new Error(`${indexLabel} references an unavailable column.`);
  const operator = String(filter.operator || '');
  const operatorsForType = allowedFilterOperators[column.type] || allowedFilterOperators.text;
  if (!operatorsForType.has(operator)) throw new Error(`Operator "${operator}" is not valid for ${column.label}.`);

  if (operator === 'is_empty') return { sql: `(${column.sql} IS NULL OR ${column.sql} = '')`, values: [] };
  if (operator === 'is_not_empty') return { sql: `(${column.sql} IS NOT NULL AND ${column.sql} <> '')`, values: [] };

  const value = normalizeFilterValue(column, operator, filter.value, column.label);
  if (operator === 'between') {
    return { sql: `${column.sql} BETWEEN ? AND ?`, values: value };
  }
  if (operator === 'in' || operator === 'not_in') {
    const placeholders = value.map(() => '?').join(', ');
    return { sql: `${column.sql} ${operator === 'in' ? 'IN' : 'NOT IN'} (${placeholders})`, values: value };
  }

  let expression = operator;
  let sqlValue = value;
  switch (operator) {
    case 'contains': expression = 'LIKE'; sqlValue = `%${value}%`; break;
    case 'not_contains': expression = 'NOT LIKE'; sqlValue = `%${value}%`; break;
    case 'starts_with': expression = 'LIKE'; sqlValue = `${value}%`; break;
    case 'ends_with': expression = 'LIKE'; sqlValue = `%${value}`; break;
    default: break;
  }
  return { sql: `${column.sql} ${expression} ?`, values: [sqlValue] };
}

function buildFilterSql(groups = []) {
  if (!Array.isArray(groups)) throw new Error('Filter groups must be an array.');
  if (groups.length === 0) return { whereSql: '', values: [] };

  const groupSql = [];
  const values = [];
  groups.forEach((group, groupIndex) => {
    if (!group || typeof group !== 'object' || !Array.isArray(group.conditions)) throw new Error(`Filter group ${groupIndex + 1} is invalid.`);
    if (group.conditions.length === 0) return;
    const conditionSql = [];
    group.conditions.forEach((condition, conditionIndex) => {
      const built = buildConditionSql(condition, `Filter group ${groupIndex + 1}, condition ${conditionIndex + 1}`);
      const connector = conditionIndex === 0 ? '' : String(condition.connector || 'AND').toUpperCase();
      if (conditionIndex > 0 && !['AND', 'OR'].includes(connector)) throw new Error(`Condition ${conditionIndex + 1} in group ${groupIndex + 1} must use AND or OR.`);
      conditionSql.push(`${connector ? ` ${connector} ` : ''}${built.sql}`);
      values.push(...built.values);
    });
    const groupConnector = groupIndex === 0 ? '' : String(group.connector || 'AND').toUpperCase();
    if (groupIndex > 0 && !['AND', 'OR'].includes(groupConnector)) throw new Error(`Filter group ${groupIndex + 1} must use AND or OR.`);
    groupSql.push(`${groupConnector ? ` ${groupConnector} ` : ''}(${conditionSql.join('')})`);
  });
  return { whereSql: groupSql.length ? `WHERE ${groupSql.join('')}` : '', values };
}

async function executeCustomView({ columns, filters, sortBy, direction }) {
  const requestedColumns = Array.isArray(columns) ? columns : [];
  const validColumns = [...new Set(requestedColumns.map((x) => String(x)))].filter((key) => customColumns[key]);
  if (validColumns.length === 0) throw new Error('Select at least one valid column.');

  const sortKey = customColumns[String(sortBy || '')] && validColumns.includes(String(sortBy))
    ? String(sortBy)
    : validColumns[0];
  const sortDirection = String(direction || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  const { whereSql, values } = buildFilterSql(filters || []);
  const selectSql = validColumns.map((key) => `${customColumns[key].sql} AS \`${key}\``).join(',\n');
  const sql = `SELECT ${selectSql} ${baseFrom} ${whereSql} ORDER BY ${customColumns[sortKey].sql} ${sortDirection}`;
  const [rows] = await pool.query(sql, values);
  return { columns: validColumns, filters: filters || [], sortBy: sortKey, direction: sortDirection.toLowerCase(), rows };
}

app.post('/api/database/custom', async (req, res) => {
  try {
    const result = await executeCustomView(req.body || {});
    res.json(result);
  } catch (error) {
    if (error.message && !error.code) return res.status(400).json({ message: error.message });
    errorResponse(res, error, 'Failed to retrieve the custom MySQL view.');
  }
});

app.get('/api/database/custom', async (req, res) => {
  try {
    const result = await executeCustomView({
      columns: String(req.query.columns || '').split(',').map((x) => x.trim()).filter(Boolean),
      filters: [],
      sortBy: req.query.sortBy,
      direction: req.query.direction
    });
    res.json(result);
  } catch (error) {
    if (error.message && !error.code) return res.status(400).json({ message: error.message });
    errorResponse(res, error, 'Failed to retrieve the custom MySQL view.');
  }
});

app.get('/api/employees/next-id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT COALESCE(MAX(employee_id), 0) + 1 AS nextId FROM employees');
    res.json({ nextId: Number(rows[0].nextId) });
  } catch (error) {
    errorResponse(res, error, 'Failed to determine the next employee ID.');
  }
});

app.get('/api/employees/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json([]);

  try {
    const like = `%${q}%`;
    const numericId = Number.parseInt(q, 10);
    const [rows] = await pool.query(
      `${fullEmployeeSelect}
       WHERE CAST(e.employee_id AS CHAR) LIKE ?
          OR e.employee_code LIKE ?
          OR p.full_name LIKE ?
          OR p.email LIKE ?
          OR p.phone LIKE ?
          OR em.department LIKE ?
          OR em.role LIKE ?
       ORDER BY e.employee_id ASC`,
      [like, like, like, like, like, like, like]
    );
    res.json(rows);
  } catch (error) {
    errorResponse(res, error, 'Failed to search employees.');
  }
});

app.get('/api/employees/:id', async (req, res) => {
  const id = getValidId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Employee ID must be a positive integer.' });
  try {
    const row = await getEmployeeById(id);
    if (!row) return res.status(404).json({ message: 'Employee not found.' });
    res.json(row);
  } catch (error) {
    errorResponse(res, error, 'Failed to fetch employee.');
  }
});

app.post('/api/employees', async (req, res) => {
  const data = validateEmployeeBody(req.body, res);
  if (!data) return;

  const id = getValidId(req.body.employee_id);
  if (!id) return res.status(400).json({ message: 'Employee ID must be a positive integer.' });

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [maxRows] = await connection.query('SELECT COALESCE(MAX(employee_id), 0) AS maxId FROM employees');
    const expectedId = Number(maxRows[0].maxId) + 1;
    if (id !== expectedId) {
      await connection.rollback();
      return res.status(409).json({ message: `Employee ID must follow ascending order. The next ID after the highest current ID is ${expectedId}.` });
    }

    const employeeCode = `EMP${String(id).padStart(3, '0')}`;

    await connection.query(
      'INSERT INTO employees (employee_id, employee_code, status) VALUES (?, ?, ?)',
      [id, employeeCode, data.status]
    );

    await connection.query(
      `INSERT INTO employee_personal
       (employee_id, full_name, email, phone, date_of_birth, gender, address, city, country, emergency_contact, emergency_phone)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, data.name, data.email, data.phone, data.dateOfBirth, data.gender, data.address, data.city, data.country, data.emergencyContact, data.emergencyPhone]
    );

    await connection.query(
      `INSERT INTO employee_employment
       (employee_id, department, role, level, salary, employment_type, date_joined, work_location)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, data.department, data.role, data.level, data.salary, data.employmentType, data.dateJoined, data.workLocation]
    );

    await connection.commit();
    const employee = await getEmployeeById(id);
    res.status(201).json({ message: `Employee #${id} added successfully across all three tables.`, employee });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'The employee ID or email already exists.' });
    errorResponse(res, error, 'Failed to add employee.');
  } finally {
    connection?.release();
  }
});

app.put('/api/employees/:id', async (req, res) => {
  const id = getValidId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Employee ID must be a positive integer.' });
  const data = validateEmployeeBody(req.body, res);
  if (!data) return;

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [existing] = await connection.query('SELECT employee_id FROM employees WHERE employee_id = ?', [id]);
    if (existing.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'Employee not found.' });
    }

    await connection.query(
      'UPDATE employees SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE employee_id = ?',
      [data.status, id]
    );

    await connection.query(
      `UPDATE employee_personal
       SET full_name = ?, email = ?, phone = ?, date_of_birth = ?, gender = ?, address = ?, city = ?, country = ?, emergency_contact = ?, emergency_phone = ?
       WHERE employee_id = ?`,
      [data.name, data.email, data.phone, data.dateOfBirth, data.gender, data.address, data.city, data.country, data.emergencyContact, data.emergencyPhone, id]
    );

    await connection.query(
      `UPDATE employee_employment
       SET department = ?, role = ?, level = ?, salary = ?, employment_type = ?, date_joined = ?, work_location = ?
       WHERE employee_id = ?`,
      [data.department, data.role, data.level, data.salary, data.employmentType, data.dateJoined, data.workLocation, id]
    );

    await connection.commit();
    const employee = await getEmployeeById(id);
    res.json({ message: `Employee #${id} updated across all three tables.`, employee });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Another employee already uses this email.' });
    errorResponse(res, error, 'Failed to update employee.');
  } finally {
    connection?.release();
  }
});

app.delete('/api/employees/:id', async (req, res) => {
  const id = getValidId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Employee ID must be a positive integer.' });
  try {
    const [result] = await pool.query('DELETE FROM employees WHERE employee_id = ?', [id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Employee not found.' });
    res.json({ message: `Employee #${id} deleted. Linked personal and employment rows were removed by ON DELETE CASCADE.` });
  } catch (error) {
    errorResponse(res, error, 'Failed to delete employee.');
  }
});

app.listen(PORT, () => console.log(`Backend running at http://localhost:${PORT}`));
