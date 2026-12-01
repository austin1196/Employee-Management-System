import { useEffect, useMemo, useState } from 'react';
import {
  createEmployee,
  deleteEmployee,
  getBackendLogs,
  getCustomView,
  getDatabaseColumns,
  getEmployees,
  getEmployeeById,
  getNextEmployeeId,
  searchEmployees,
  subscribeToClientEvents,
  updateEmployee
} from './api';

const baseEmployeeForm = {
  employee_id: '',
  name: '',
  email: '',
  phone: '',
  date_of_birth: '',
  gender: '',
  address: '',
  city: '',
  country: 'Kuwait',
  emergency_contact: '',
  emergency_phone: '',
  department: '',
  role: '',
  level: 'Mid',
  salary: '',
  employment_type: 'Full Time',
  date_joined: '',
  work_location: 'Kuwait City',
  status: 'Active'
};

const createEmptyNewForm = () => ({ ...baseEmployeeForm });
const createEmptyManageForm = () => ({ ...baseEmployeeForm });

const navItems = [
  ['home', 'New Employee', 'Create employee record'],
  ['manage', 'Manage Records', 'Search, update or delete'],
  ['database', 'Live Database', 'Live + custom SQL views'],
  ['activity', 'Activity Logs', 'Frontend ↔ backend traffic']
];

function getPath() {
  return window.location.hash.replace(/^#\/?/, '') || 'home';
}

const fallbackDatabaseColumns = [
  ['employee_id','Employee ID','Employees','number'],
  ['employee_code','Employee Code','Employees','text'],
  ['status','Status','Employees','text'],
  ['created_at','Created At','Employees','date'],
  ['updated_at','Updated At','Employees','date'],
  ['full_name','Name','Personal','text'],
  ['email','Email','Personal','text'],
  ['phone','Phone','Personal','text'],
  ['date_of_birth','Date of Birth','Personal','date'],
  ['gender','Gender','Personal','text'],
  ['address','Address','Personal','text'],
  ['city','City','Personal','text'],
  ['country','Country','Personal','text'],
  ['emergency_contact','Emergency Contact','Personal','text'],
  ['emergency_phone','Emergency Phone','Personal','text'],
  ['department','Department','Employment','text'],
  ['role','Role','Employment','text'],
  ['level','Level','Employment','text'],
  ['salary','Salary','Employment','number'],
  ['employment_type','Employment Type','Employment','text'],
  ['date_joined','Date Joined','Employment','date'],
  ['work_location','Work Location','Employment','text']
].map(([key,label,source,type]) => ({key,label,source,type}));

const filterOperatorOptions = {
  text: [
    ['=', 'Equals'],
    ['!=', 'Not equals'],
    ['contains', 'Contains'],
    ['not_contains', 'Does not contain'],
    ['starts_with', 'Starts with'],
    ['ends_with', 'Ends with'],
    ['in', 'In (multiple values)'],
    ['not_in', 'Not in (multiple values)'],
    ['between', 'Between'],
    ['is_empty', 'Is empty'],
    ['is_not_empty', 'Is not empty']
  ],
  number: [
    ['=', 'Equals'],
    ['!=', 'Not equals'],
    ['>', 'Greater than'],
    ['<', 'Less than'],
    ['>=', 'Greater than or equal'],
    ['<=', 'Less than or equal'],
    ['in', 'In (multiple values)'],
    ['not_in', 'Not in (multiple values)'],
    ['between', 'Between'],
    ['is_empty', 'Is empty'],
    ['is_not_empty', 'Is not empty']
  ],
  date: [
    ['=', 'On date'],
    ['!=', 'Not on date'],
    ['>', 'After'],
    ['<', 'Before'],
    ['>=', 'On or after'],
    ['<=', 'On or before'],
    ['is_empty', 'Is empty'],
    ['is_not_empty', 'Is not empty']
  ]
};

const getFilterOperators = (column) => filterOperatorOptions[column?.type] || filterOperatorOptions.text;
const requiresFilterValue = (operator) => !['is_empty', 'is_not_empty'].includes(operator);

function parseDateOnly(value) {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value);
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function formatDateOnly(value) {
  const parts = parseDateOnly(value);
  if (!parts) return String(value);
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC'
  }).format(new Date(Date.UTC(parts.year, parts.month - 1, parts.day)));
}

function formatTimestamp(value) {
  if (value === null || value === undefined || value === '') return '—';
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString();
}

function formatCell(value, key) {
  if (value === null || value === undefined || value === '') return '—';
  if (key === 'salary') return Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (key === 'created_at' || key === 'updated_at') return formatTimestamp(value);
  if (key === 'date_of_birth' || key === 'date_joined') return formatDateOnly(value);
  return String(value);
}

function mapEmployeeToForm(employee) {
  return {
    employee_id: String(employee.employee_id ?? ''),
    name: employee.full_name || '',
    email: employee.email || '',
    phone: employee.phone || '',
    date_of_birth: employee.date_of_birth ? String(employee.date_of_birth).slice(0, 10) : '',
    gender: employee.gender || '',
    address: employee.address || '',
    city: employee.city || '',
    country: employee.country || 'Kuwait',
    emergency_contact: employee.emergency_contact || '',
    emergency_phone: employee.emergency_phone || '',
    department: employee.department || '',
    role: employee.role || '',
    level: employee.level || 'Mid',
    salary: employee.salary ?? '',
    employment_type: employee.employment_type || 'Full Time',
    date_joined: employee.date_joined ? String(employee.date_joined).slice(0, 10) : '',
    work_location: employee.work_location || 'Kuwait City',
    status: employee.status || 'Active'
  };
}

function App() {
  const [page, setPage] = useState(getPath());
  const [newForm, setNewForm] = useState(createEmptyNewForm);
  const [manageForm, setManageForm] = useState(createEmptyManageForm);
  const [employees, setEmployees] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [notice, setNotice] = useState({ type: '', text: '' });
  const [loading, setLoading] = useState(false);
  const [selectingEmployee, setSelectingEmployee] = useState(false);
  const [backendLogs, setBackendLogs] = useState([]);
  const [clientLogs, setClientLogs] = useState([]);
  const [dbTab, setDbTab] = useState('live');
  const [dbColumns, setDbColumns] = useState(fallbackDatabaseColumns);
  const [selectedColumns, setSelectedColumns] = useState(['employee_id', 'full_name', 'department', 'role', 'level', 'salary']);
  const [columnToAdd, setColumnToAdd] = useState('');
  const [selectedToRemove, setSelectedToRemove] = useState([]);
  const [customRows, setCustomRows] = useState([]);
  const [sortBy, setSortBy] = useState('employee_id');
  const [direction, setDirection] = useState('asc');
  const [customLoading, setCustomLoading] = useState(false);
  const [filterGroups, setFilterGroups] = useState([]);
  const [selectedFiltersToRemove, setSelectedFiltersToRemove] = useState([]);

  const showNotice = (type, text) => {
    setNotice({ type, text });
    window.clearTimeout(showNotice.timer);
    showNotice.timer = window.setTimeout(() => setNotice({ type: '', text: '' }), 4200);
  };

  const navigate = (target) => { window.location.hash = `/${target}`; };

  useEffect(() => {
    const onHashChange = () => {
      setPage(getPath());
      setNotice({ type: '', text: '' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToClientEvents(setClientLogs);
    return () => unsubscribe();
  }, []);

  const loadNextId = async () => {
    try {
      const response = await getNextEmployeeId();
      setNewForm((current) => ({ ...current, employee_id: String(response.data.nextId) }));
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Could not determine the next employee ID.');
    }
  };

  useEffect(() => {
    if (page === 'home') {
      setNewForm(createEmptyNewForm());
      loadNextId();
    }
    if (page === 'manage') {
      setManageForm(createEmptyManageForm());
      setSelectedEmployee(null);
      setSearchResults([]);
      setSearchTerm('');
    }
  }, [page]);

  useEffect(() => {
    if (page !== 'manage' || searchTerm.trim().length < 1) {
      setSearchResults([]);
      return undefined;
    }
    const timer = window.setTimeout(async () => {
      try {
        const response = await searchEmployees(searchTerm.trim());
        setSearchResults(response.data);
      } catch (err) {
        showNotice('error', err.response?.data?.message || 'Search failed.');
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchTerm, page]);

  const loadLiveData = async () => {
    try {
      setLoading(true);
      const response = await getEmployees();
      setEmployees(response.data);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Could not load live MySQL data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (page !== 'database') return undefined;
    loadLiveData();
    const timer = window.setInterval(loadLiveData, 3000);
    return () => window.clearInterval(timer);
  }, [page]);

  useEffect(() => {
    if (page !== 'database') return undefined;
    const loadColumns = async () => {
      try {
        const response = await getDatabaseColumns();
        setDbColumns(Array.isArray(response.data) && response.data.length ? response.data : fallbackDatabaseColumns);
      } catch (err) {
        // Keep the local column map so the Live Database can still render while the metadata endpoint is unavailable.
        setDbColumns(fallbackDatabaseColumns);
        showNotice('error', err.response?.data?.message || 'Could not load database metadata; using the built-in column map.');
      }
    };
    loadColumns();
  }, [page]);

  const hasIncompleteFilters = filterGroups.some((group) => group.conditions.some((filter) => {
    const needsValue = requiresFilterValue(filter.operator);
    if (!filter.column || !filter.operator || !needsValue) return !filter.column || !filter.operator;
    if (filter.operator === 'between') return !filter.value?.from || !filter.value?.to;
    if (filter.operator === 'in' || filter.operator === 'not_in') return !Array.isArray(filter.value) || filter.value.length === 0;
    return String(filter.value ?? '').trim() === '';
  }));

  useEffect(() => {
    if (page !== 'database' || dbTab !== 'custom' || selectedColumns.length === 0) return undefined;
    if (hasIncompleteFilters) {
      setCustomRows([]);
      return undefined;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        setCustomLoading(true);
        const safeSortBy = selectedColumns.includes(sortBy) ? sortBy : selectedColumns[0];
        const response = await getCustomView(selectedColumns, filterGroups, safeSortBy, direction);
        if (!cancelled) {
          setCustomRows(response.data.rows);
          setSortBy(response.data.sortBy);
          setDirection(response.data.direction);
        }
      } catch (err) {
        if (!cancelled) showNotice('error', err.response?.data?.message || 'Could not load custom database view.');
      } finally {
        if (!cancelled) setCustomLoading(false);
      }
    }, 280);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [page, dbTab, selectedColumns, sortBy, direction, filterGroups, hasIncompleteFilters]);

  const loadBackendLogs = async () => {
    try {
      const response = await getBackendLogs();
      setBackendLogs(response.data);
    } catch {
      // Avoid a second error message for the log-polling request itself.
    }
  };

  useEffect(() => {
    if (page !== 'activity') return undefined;
    loadBackendLogs();
    const timer = window.setInterval(loadBackendLogs, 1000);
    return () => window.clearInterval(timer);
  }, [page]);

  const handleChange = (event, setter) => {
    const { name, value } = event.target;
    if (name === 'phone' || name === 'emergency_phone') {
      if (!/^\d*$/.test(value) || value.length > 8) return;
      setter((current) => ({ ...current, [name]: value }));
      return;
    }
    setter((current) => ({ ...current, [name]: value }));
  };

  const validateForm = (form) => {
    const required = ['name', 'email', 'phone', 'department', 'role', 'level', 'salary', 'employment_type', 'date_joined'];
    if (required.some((field) => !String(form[field] || '').trim())) {
      showNotice('warning', 'Complete all required employee fields before continuing.');
      return false;
    }
    if (!/^\d{8}$/.test(String(form.phone))) {
      showNotice('warning', 'Phone number must contain exactly 8 digits.');
      return false;
    }
    if (form.emergency_phone && !/^\d{8}$/.test(String(form.emergency_phone))) {
      showNotice('warning', 'Emergency phone must contain exactly 8 digits.');
      return false;
    }
    if (form.gender && !['Male', 'Female'].includes(form.gender)) {
      showNotice('warning', 'Gender must be Male or Female.');
      return false;
    }
    return true;
  };

  const handleAdd = async () => {
    if (!validateForm(newForm)) return;
    try {
      setLoading(true);
      const response = await createEmployee({ ...newForm, employee_id: Number(newForm.employee_id), salary: Number(newForm.salary) });
      showNotice('success', response.data.message);
      setNewForm(createEmptyNewForm());
      await loadNextId();
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Failed to add employee.');
    } finally {
      setLoading(false);
    }
  };

  const selectEmployee = async (result) => {
    setSelectingEmployee(true);
    try {
      const response = await getEmployeeById(result.employee_id);
      setSelectedEmployee(response.data);
      setManageForm(mapEmployeeToForm(response.data));
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Could not load the selected employee from MySQL.');
    } finally {
      setSelectingEmployee(false);
    }
  };

  const handleUpdate = async () => {
    if (!selectedEmployee) {
      showNotice('warning', 'Search for and select an existing employee first.');
      return;
    }
    if (!validateForm(manageForm)) return;
    try {
      setLoading(true);
      const response = await updateEmployee(selectedEmployee.employee_id, { ...manageForm, salary: Number(manageForm.salary) });
      const updatedEmployee = response.data.employee;
      setSelectedEmployee(updatedEmployee);
      setManageForm(mapEmployeeToForm(updatedEmployee));
      const refreshed = await searchEmployees(searchTerm.trim());
      setSearchResults(refreshed.data);
      showNotice('success', response.data.message);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Failed to update employee.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedEmployee) {
      showNotice('warning', 'Search for and select an existing employee first.');
      return;
    }
    const confirmed = window.confirm(`Delete employee #${selectedEmployee.employee_id} — ${selectedEmployee.full_name}? This removes the linked personal and employment records too.`);
    if (!confirmed) return;
    try {
      setLoading(true);
      const response = await deleteEmployee(selectedEmployee.employee_id);
      showNotice('success', response.data.message);
      setSelectedEmployee(null);
      setManageForm(createEmptyManageForm());
      const refreshed = searchTerm.trim() ? await searchEmployees(searchTerm.trim()) : { data: [] };
      setSearchResults(refreshed.data);
    } catch (err) {
      showNotice('error', err.response?.data?.message || 'Failed to delete employee.');
    } finally {
      setLoading(false);
    }
  };

  const addColumn = () => {
    if (!columnToAdd || selectedColumns.includes(columnToAdd)) return;
    setSelectedColumns((current) => [...current, columnToAdd]);
    setColumnToAdd('');
  };

  const removeSelectedColumns = () => {
    if (selectedToRemove.length === 0) return;
    setSelectedColumns((current) => current.filter((key) => !selectedToRemove.includes(key)));
    setSelectedToRemove([]);
  };

  const removeOneColumn = (key) => {
    setSelectedColumns((current) => current.filter((item) => item !== key));
    setSelectedToRemove((current) => current.filter((item) => item !== key));
  };

  const clearAllColumns = () => {
    setSelectedColumns([]);
    setCustomRows([]);
    setSelectedToRemove([]);
  };

  const newFilterId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const defaultCondition = (columnKey = dbColumns[0]?.key || '') => {
    const column = customColumnMap[columnKey] || dbColumns[0];
    const defaultOperator = getFilterOperators(column)[0]?.[0] || '=';
    return { id: newFilterId(), connector: 'AND', column: columnKey, operator: defaultOperator, value: defaultOperator === 'between' ? { from: '', to: '' } : defaultOperator === 'in' || defaultOperator === 'not_in' ? [] : '' };
  };

  const addFilterGroup = () => {
    setFilterGroups((current) => [...current, { id: newFilterId(), connector: current.length ? 'AND' : 'AND', conditions: [defaultCondition()] }]);
  };

  const addFilter = (groupId) => {
    setFilterGroups((current) => current.map((group) => group.id === groupId ? { ...group, conditions: [...group.conditions, defaultCondition()] } : group));
  };

  const updateFilter = (groupId, filterId, field, value) => {
    setFilterGroups((current) => current.map((group) => group.id !== groupId ? group : {
      ...group,
      conditions: group.conditions.map((filter) => {
        if (filter.id !== filterId) return filter;
        if (field === 'column') {
          const column = customColumnMap[value];
          const options = getFilterOperators(column);
          const nextOperator = options.some(([operator]) => operator === filter.operator) ? filter.operator : options[0][0];
          const nextValue = nextOperator === 'between' ? { from: '', to: '' } : nextOperator === 'in' || nextOperator === 'not_in' ? [] : '';
          return { ...filter, column: value, operator: nextOperator, value: nextValue };
        }
        if (field === 'operator') {
          const nextValue = value === 'between' ? { from: '', to: '' } : value === 'in' || value === 'not_in' ? [] : '';
          return { ...filter, operator: value, value: nextValue };
        }
        return { ...filter, [field]: value };
      })
    }));
  };

  const removeFilter = (groupId, filterId) => {
    setFilterGroups((current) => current.map((group) => group.id === groupId ? { ...group, conditions: group.conditions.filter((filter) => filter.id !== filterId) } : group).filter((group) => group.conditions.length > 0));
    setSelectedFiltersToRemove((current) => current.filter((id) => id !== filterId));
  };

  const removeSelectedFilters = () => {
    if (selectedFiltersToRemove.length === 0) return;
    setFilterGroups((current) => current.map((group) => ({ ...group, conditions: group.conditions.filter((filter) => !selectedFiltersToRemove.includes(filter.id)) })).filter((group) => group.conditions.length > 0));
    setSelectedFiltersToRemove([]);
  };

  const removeFilterGroup = (groupId) => {
    setFilterGroups((current) => current.filter((group) => group.id !== groupId));
  };

  const clearAllFilters = () => {
    setFilterGroups([]);
    setSelectedFiltersToRemove([]);
    setCustomRows([]);
  };

  const clearNewForm = () => {
    setNewForm(createEmptyNewForm());
    loadNextId();
  };

  const clearManageRecord = () => {
    setSelectedEmployee(null);
    setManageForm(createEmptyManageForm());
    setSearchTerm('');
    setSearchResults([]);
  };

  const customColumnMap = useMemo(() => Object.fromEntries(dbColumns.map((item) => [item.key, item])), [dbColumns]);
  const availableColumns = dbColumns.filter((item) => !selectedColumns.includes(item.key));
  const statusClass = (status) => Number(status) >= 400 || status === 'network error' ? 'bad' : status === 'pending' ? 'pending' : 'ok';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <div className="brand-mark">EM</div>
          <div><div className="brand-name">Enterprise Desk</div><div className="brand-caption">Employee Operations</div></div>
        </div>
        <nav className="main-nav" aria-label="Primary navigation">
          {navItems.map(([key, label, caption]) => (
            <a key={key} href={`#/${key}`} className={`nav-link ${page === key ? 'active' : ''}`} onClick={() => navigate(key)}>
              <span className="nav-indicator" />
              <span><strong>{label}</strong><small>{caption}</small></span>
            </a>
          ))}
        </nav>
        <div className="sidebar-footer"><div className="system-dot" /><div><strong>System online</strong><span>React · Express · MySQL</span></div></div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div><span className="topbar-kicker">EMPLOYEE OPERATIONS</span><h1>{navItems.find(([key]) => key === page)?.[1] || 'Employee Operations'}</h1></div>
          <div className="topbar-meta"><span className="api-pill">API :5000</span><span className="db-pill">MYSQL :3306</span></div>
        </header>

        {notice.text && <div className={`toast ${notice.type}`}>{notice.text}</div>}

        {page === 'home' && (
          <section className="page-grid">
            <div className="page-copy"><span className="section-label">NEW RECORD</span><h2>Create an employee profile</h2><p>Enter a new employee here. These values are stored only in the New Employee form until Add succeeds; Manage Records loads saved data separately from MySQL.</p></div>
            <section className="card form-card">
              <div className="card-head"><div><span className="section-label">IDENTITY</span><h3>Employee information</h3></div><span className="record-chip">Next ID {newForm.employee_id || '—'}</span></div>
              <div className="form-grid">
                <label>Employee ID<input name="employee_id" value={newForm.employee_id} readOnly /></label>
                <label>Status<select name="status" value={newForm.status} onChange={(e) => handleChange(e, setNewForm)}><option>Active</option><option>On Leave</option><option>Inactive</option></select></label>
                <label>Full name *<input name="name" value={newForm.name} onChange={(e) => handleChange(e, setNewForm)} pattern="[A-Za-zÀ-ÖØ-öø-ÿ' .-]{2,120}" maxLength={120} placeholder="e.g. John Smith" /></label>
                <label>Email *<input type="email" name="email" value={newForm.email} onChange={(e) => handleChange(e, setNewForm)} maxLength={180} placeholder="john@company.com" /></label>
                <label>Phone *<input type="tel" name="phone" value={newForm.phone} onChange={(e) => handleChange(e, setNewForm)} inputMode="numeric" maxLength={8} pattern="[0-9]{8}" placeholder="8 digits" /></label>
                <label>Date of birth<input type="date" name="date_of_birth" value={newForm.date_of_birth} onChange={(e) => handleChange(e, setNewForm)} /></label>
                <label>Gender<select name="gender" value={newForm.gender} onChange={(e) => handleChange(e, setNewForm)}><option value="">Select</option><option value="Male">Male</option><option value="Female">Female</option></select></label>
                <label>City<input name="city" value={newForm.city} onChange={(e) => handleChange(e, setNewForm)} maxLength={100} pattern="[A-Za-zÀ-ÖØ-öø-ÿ' .-]{2,100}" placeholder="Kuwait City" /></label>
                <label>Country<input name="country" value={newForm.country} onChange={(e) => handleChange(e, setNewForm)} maxLength={100} /></label>
                <label className="wide">Address<input name="address" value={newForm.address} onChange={(e) => handleChange(e, setNewForm)} maxLength={255} placeholder="Street / building / area" /></label>
                <label>Emergency contact<input name="emergency_contact" value={newForm.emergency_contact} onChange={(e) => handleChange(e, setNewForm)} maxLength={120} /></label>
                <label>Emergency phone<input type="tel" name="emergency_phone" value={newForm.emergency_phone} onChange={(e) => handleChange(e, setNewForm)} inputMode="numeric" maxLength={8} pattern="[0-9]{8}" placeholder="8 digits" /></label>
                <div className="form-section-label wide">EMPLOYMENT</div>
                <label>Department *<input name="department" value={newForm.department} onChange={(e) => handleChange(e, setNewForm)} maxLength={100} placeholder="Sales" /></label>
                <label>Role *<input name="role" value={newForm.role} onChange={(e) => handleChange(e, setNewForm)} maxLength={100} placeholder="Account Manager" /></label>
                <label>Level *<select name="level" value={newForm.level} onChange={(e) => handleChange(e, setNewForm)}><option>Junior</option><option>Mid</option><option>Senior</option><option>Lead</option><option>Executive</option></select></label>
                <label>Salary *<input type="number" min="0" step="0.01" name="salary" value={newForm.salary} onChange={(e) => handleChange(e, setNewForm)} placeholder="50000.00" /></label>
                <label>Employment type *<select name="employment_type" value={newForm.employment_type} onChange={(e) => handleChange(e, setNewForm)}><option>Full Time</option><option>Part Time</option><option>Remote</option><option>Intern</option></select></label>
                <label>Date joined *<input type="date" name="date_joined" value={newForm.date_joined} onChange={(e) => handleChange(e, setNewForm)} /></label>
                <label>Work location<input name="work_location" value={newForm.work_location} onChange={(e) => handleChange(e, setNewForm)} maxLength={120} /></label>
              </div>
              <div className="action-row"><button className="action-button add" onClick={handleAdd} disabled={loading}>Add</button><button className="action-button clear" onClick={clearNewForm} disabled={loading}>Clear</button></div>
            </section>
          </section>
        )}

        {page === 'manage' && (
          <section className="page-grid">
            <div className="page-copy"><span className="section-label">RECORD MANAGEMENT</span><h2>Search an existing employee</h2><p>Search MySQL by employee ID, code, name, email, phone, department or role. Selecting a result fetches the saved record directly from the backend.</p></div>
            <section className="card search-card">
              <label className="search-label">Search database<input className="search-input" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search ID, name, email, phone, department..." /></label>
              <div className="results-list">
                {!searchTerm.trim() && <div className="empty-state">Start typing to query the MySQL database.</div>}
                {searchTerm.trim() && selectingEmployee && <div className="empty-state">Loading the selected employee from MySQL…</div>}
                {searchTerm.trim() && !selectingEmployee && searchResults.length === 0 && <div className="empty-state">No matching employees found.</div>}
                {searchResults.map((employee) => <div key={employee.employee_id} className={`result-row ${selectedEmployee?.employee_id === employee.employee_id ? 'selected' : ''}`} onClick={() => selectEmployee(employee)}><div className="result-id">#{employee.employee_id}</div><div className="result-main"><strong>{employee.full_name}</strong><span>{employee.email}</span></div><div className="result-meta">{employee.department} · {employee.level} · {Number(employee.salary).toLocaleString()}</div></div>)}
              </div>
            </section>
            <section className="card form-card compact">
              <div className="card-head"><div><span className="section-label">SELECTED RECORD</span><h3>{selectedEmployee ? `Employee #${selectedEmployee.employee_id}` : 'No employee selected'}</h3></div><span className="record-chip">Search → Load → Update/Delete</span></div>
              <div className="form-grid">
                <label>Employee ID<input value={manageForm.employee_id} readOnly /></label>
                <label>Status<select name="status" value={manageForm.status} onChange={(e) => handleChange(e, setManageForm)} disabled={!selectedEmployee}><option>Active</option><option>On Leave</option><option>Inactive</option></select></label>
                <label>Full name<input name="name" value={manageForm.name} onChange={(e) => handleChange(e, setManageForm)} pattern="[A-Za-zÀ-ÖØ-öø-ÿ' .-]{2,120}" maxLength={120} disabled={!selectedEmployee} /></label>
                <label>Email<input type="email" name="email" value={manageForm.email} onChange={(e) => handleChange(e, setManageForm)} maxLength={180} disabled={!selectedEmployee} /></label>
                <label>Phone<input type="tel" name="phone" value={manageForm.phone} onChange={(e) => handleChange(e, setManageForm)} inputMode="numeric" maxLength={8} pattern="[0-9]{8}" disabled={!selectedEmployee} /></label>
                <label>Date of birth<input type="date" name="date_of_birth" value={manageForm.date_of_birth} onChange={(e) => handleChange(e, setManageForm)} disabled={!selectedEmployee} /></label>
                <label>Gender<select name="gender" value={manageForm.gender} onChange={(e) => handleChange(e, setManageForm)} disabled={!selectedEmployee}><option value="">Select</option><option value="Male">Male</option><option value="Female">Female</option></select></label>
                <label>City<input name="city" value={manageForm.city} onChange={(e) => handleChange(e, setManageForm)} pattern="[A-Za-zÀ-ÖØ-öø-ÿ' .-]{2,100}" maxLength={100} disabled={!selectedEmployee} /></label>
                <label>Country<input name="country" value={manageForm.country} onChange={(e) => handleChange(e, setManageForm)} maxLength={100} disabled={!selectedEmployee} /></label>
                <label className="wide">Address<input name="address" value={manageForm.address} onChange={(e) => handleChange(e, setManageForm)} maxLength={255} disabled={!selectedEmployee} /></label>
                <label>Emergency contact<input name="emergency_contact" value={manageForm.emergency_contact} onChange={(e) => handleChange(e, setManageForm)} maxLength={120} disabled={!selectedEmployee} /></label>
                <label>Emergency phone<input type="tel" name="emergency_phone" value={manageForm.emergency_phone} onChange={(e) => handleChange(e, setManageForm)} inputMode="numeric" maxLength={8} pattern="[0-9]{8}" disabled={!selectedEmployee} /></label>
                <div className="form-section-label wide">EMPLOYMENT</div>
                <label>Department<input name="department" value={manageForm.department} onChange={(e) => handleChange(e, setManageForm)} maxLength={100} disabled={!selectedEmployee} /></label>
                <label>Role<input name="role" value={manageForm.role} onChange={(e) => handleChange(e, setManageForm)} maxLength={100} disabled={!selectedEmployee} /></label>
                <label>Level<select name="level" value={manageForm.level} onChange={(e) => handleChange(e, setManageForm)} disabled={!selectedEmployee}><option>Junior</option><option>Mid</option><option>Senior</option><option>Lead</option><option>Executive</option></select></label>
                <label>Salary<input type="number" min="0" step="0.01" name="salary" value={manageForm.salary} onChange={(e) => handleChange(e, setManageForm)} disabled={!selectedEmployee} /></label>
                <label>Employment type<select name="employment_type" value={manageForm.employment_type} onChange={(e) => handleChange(e, setManageForm)} disabled={!selectedEmployee}><option>Full Time</option><option>Part Time</option><option>Remote</option><option>Intern</option></select></label>
                <label>Date joined<input type="date" name="date_joined" value={manageForm.date_joined} onChange={(e) => handleChange(e, setManageForm)} disabled={!selectedEmployee} /></label>
                <label>Work location<input name="work_location" value={manageForm.work_location} onChange={(e) => handleChange(e, setManageForm)} maxLength={120} disabled={!selectedEmployee} /></label>
              </div>
              <div className="action-row"><button className="action-button update" onClick={handleUpdate} disabled={loading || !selectedEmployee}>Update</button><button className="action-button delete" onClick={handleDelete} disabled={loading || !selectedEmployee}>Delete</button><button className="action-button clear" onClick={clearManageRecord} disabled={loading}>Clear record</button></div>
            </section>
          </section>
        )}

        {page === 'database' && (
          <section className="page-grid">
            <div className="page-copy"><span className="section-label">DATABASE INTELLIGENCE</span><h2>Live and custom database views</h2><p>The Live Database is a fresh joined query against MySQL. The Custom View sends your selected columns, filters and sort to Express, which builds a safe parameterized query.</p></div>
            <div className="db-tabs"><button className={`tab ${dbTab === 'live' ? 'active' : ''}`} onClick={() => setDbTab('live')}>Live Database</button><button className={`tab ${dbTab === 'custom' ? 'active' : ''}`} onClick={() => setDbTab('custom')}>Custom View</button></div>
            {dbTab === 'live' && <section className="card data-card"><div className="table-toolbar"><div><span className="section-label">REAL-TIME JOINED VIEW</span><h3>{employees.length} employees · refreshed every 3 seconds</h3><small className="muted">Source: MySQL → Express → React</small></div><span className="live-indicator"><span />MySQL live</span></div><div className="table-wrap"><table><thead><tr>{dbColumns.map((col) => <th key={col.key}>{col.label}</th>)}</tr></thead><tbody>{employees.map((row) => <tr key={row.employee_id}>{dbColumns.map((col) => <td key={col.key}>{formatCell(row[col.key], col.key)}</td>)}</tr>)}</tbody></table>{!loading && employees.length === 0 && <div className="empty-state">No employee records were returned by MySQL. Check the backend log or /api/database/live.</div>}</div></section>}

            {dbTab === 'custom' && (
              <>
                <section className="card custom-builder">
                  <div className="builder-head"><div><span className="section-label">CUSTOM QUERY VIEW</span><h3>Build a live SQL view from three tables</h3></div><div className="builder-note">Every change is sent to Express. The backend validates the selected fields, filters and sort before querying MySQL.</div></div>
                  <div className="control-grid">
                    <label>Available column<select value={columnToAdd} onChange={(e) => setColumnToAdd(e.target.value)}><option value="">Choose a column…</option>{availableColumns.map((col) => <option key={col.key} value={col.key}>{col.source} · {col.label}</option>)}</select></label>
                    <label>Sort by<select value={selectedColumns.includes(sortBy) ? sortBy : selectedColumns[0] || ''} onChange={(e) => setSortBy(e.target.value)} disabled={selectedColumns.length === 0}>{selectedColumns.map((key) => <option key={key} value={key}>{customColumnMap[key]?.label || key}</option>)}</select></label>
                    <label>Direction<select value={direction} onChange={(e) => setDirection(e.target.value)} disabled={selectedColumns.length === 0}><option value="asc">Ascending (A → Z / low → high)</option><option value="desc">Descending (Z → A / high → low)</option></select></label>
                  </div>
                  <div className="builder-actions"><button className="control-button" onClick={addColumn} disabled={!columnToAdd}>Add column</button><button className="control-button" onClick={removeSelectedColumns} disabled={selectedToRemove.length === 0}>Remove selected columns</button><button className="control-button subtle" onClick={clearAllColumns} disabled={selectedColumns.length === 0}>Clear all columns</button></div>
                  <div className="selected-columns"><div className="selected-title">Current columns · {selectedColumns.length} selected</div>{selectedColumns.length === 0 ? <div className="empty-builder">No columns selected. Add at least one column to query MySQL.</div> : <div className="column-chip-list">{selectedColumns.map((key) => <label className={`column-chip ${selectedToRemove.includes(key) ? 'marked' : ''}`} key={key}><input type="checkbox" checked={selectedToRemove.includes(key)} onChange={() => setSelectedToRemove((current) => current.includes(key) ? current.filter((x) => x !== key) : [...current, key])} /><span>{customColumnMap[key]?.source} · {customColumnMap[key]?.label}</span><button type="button" aria-label={`Remove ${customColumnMap[key]?.label}`} onClick={(e) => { e.preventDefault(); removeOneColumn(key); }}>×</button></label>)}</div>}</div>
                </section>

                <section className="card custom-builder filter-builder">
                  <div className="builder-head"><div><span className="section-label">FILTERS</span><h3>Grouped AND / OR filters</h3></div><div className="builder-note">Each group is parenthesized. Use AND / OR inside a group and between groups. IN / NOT IN supports multiple values; BETWEEN supports a range.</div></div>
                  {filterGroups.map((group, groupIndex) => (
                    <div className="filter-group" key={group.id}>
                      <div className="filter-group-head">
                        <strong>Group {groupIndex + 1}</strong>
                        {groupIndex > 0 && <select value={group.connector} onChange={(e) => setFilterGroups((current) => current.map((g) => g.id === group.id ? { ...g, connector: e.target.value } : g))}><option>AND</option><option>OR</option></select>}
                        <span className="group-note">{groupIndex > 0 ? 'joins this group' : 'first group'}</span>
                        <button type="button" className="remove-filter" onClick={() => removeFilterGroup(group.id)} aria-label="Remove filter group">×</button>
                      </div>
                      {group.conditions.map((filter, index) => {
                        const column = customColumnMap[filter.column];
                        const operators = getFilterOperators(column);
                        const multiValues = filter.operator === 'in' || filter.operator === 'not_in';
                        const between = filter.operator === 'between';
                        const options = employees.map((row) => row[filter.column]).filter((v) => v !== null && v !== undefined && v !== '').map(String).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
                        return (
                          <div className="filter-row" key={filter.id}>
                            <label className="filter-check"><input type="checkbox" checked={selectedFiltersToRemove.includes(filter.id)} onChange={() => setSelectedFiltersToRemove((current) => current.includes(filter.id) ? current.filter((id) => id !== filter.id) : [...current, filter.id])} /></label>
                            {index > 0 ? <select className="connector-select" value={filter.connector} onChange={(e) => updateFilter(group.id, filter.id, 'connector', e.target.value)}><option>AND</option><option>OR</option></select> : <span className="connector-placeholder">WHERE</span>}
                            <select value={filter.column} onChange={(e) => updateFilter(group.id, filter.id, 'column', e.target.value)}>{dbColumns.map((col) => <option key={col.key} value={col.key}>{col.source} · {col.label}</option>)}</select>
                            <select value={filter.operator} onChange={(e) => updateFilter(group.id, filter.id, 'operator', e.target.value)}>{operators.map(([op, label]) => <option key={op} value={op}>{label}</option>)}</select>
                            {multiValues ? <select className="filter-value multi-select" multiple value={Array.isArray(filter.value) ? filter.value : []} onChange={(e) => updateFilter(group.id, filter.id, 'value', Array.from(e.target.selectedOptions, (option) => option.value))}>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select> : between ? <div className="between-values"><input className="filter-value" type={column?.type === 'number' ? 'number' : column?.type === 'date' ? 'date' : 'text'} value={filter.value?.from || ''} onChange={(e) => updateFilter(group.id, filter.id, 'value', { ...(filter.value || {}), from: e.target.value })} placeholder="From" /><input className="filter-value" type={column?.type === 'number' ? 'number' : column?.type === 'date' ? 'date' : 'text'} value={filter.value?.to || ''} onChange={(e) => updateFilter(group.id, filter.id, 'value', { ...(filter.value || {}), to: e.target.value })} placeholder="To" /></div> : requiresFilterValue(filter.operator) ? <input className="filter-value" type={column?.type === 'number' ? 'number' : column?.type === 'date' ? 'date' : 'text'} value={filter.value} onChange={(e) => updateFilter(group.id, filter.id, 'value', e.target.value)} placeholder={column?.type === 'number' ? 'e.g. 50000' : column?.type === 'date' ? 'YYYY-MM-DD' : 'Enter value'} /> : <span className="no-value">No value needed</span>}
                            <button type="button" className="remove-filter" onClick={() => removeFilter(group.id, filter.id)} aria-label="Remove filter">×</button>
                          </div>
                        );
                      })}
                      <button className="control-button subtle group-add" onClick={() => addFilter(group.id)}>Add condition</button>
                    </div>
                  ))}
                  {filterGroups.length === 0 && <div className="empty-builder">No filters applied. The custom query returns all rows for the selected columns.</div>}
                  <div className="builder-actions filter-actions"><button className="control-button" onClick={addFilterGroup}>Add filter group</button><button className="control-button" onClick={removeSelectedFilters} disabled={selectedFiltersToRemove.length === 0}>Remove selected</button><button className="control-button subtle" onClick={clearAllFilters} disabled={filterGroups.length === 0}>Clear all filters</button></div>
                </section>

                <section className="card data-card custom-results"><div className="table-toolbar"><div><span className="section-label">DATABASE RESPONSE</span><h3>{customLoading ? 'Querying MySQL…' : `${customRows.length} matching rows`}</h3></div><span className="source-badge">Validated columns + filters → SQL → MySQL</span></div><div className="table-wrap"><table><thead><tr>{selectedColumns.map((key) => <th key={key}>{customColumnMap[key]?.label}</th>)}</tr></thead><tbody>{customRows.map((row, index) => <tr key={`${row.employee_id ?? index}-${index}`}>{selectedColumns.map((key) => <td key={key}>{formatCell(row[key], key)}</td>)}</tr>)}</tbody></table>{selectedColumns.length === 0 ? <div className="empty-state">Clear all columns leaves the query empty until you add another column.</div> : hasIncompleteFilters ? <div className="empty-state">Complete every filter value to run the custom query.</div> : null}</div></section>
              </>
            )}
          </section>
        )}

        {page === 'activity' && (
          <section className="page-grid">
            <div className="page-copy"><span className="section-label">OBSERVABILITY</span><h2>Frontend ↔ backend activity</h2><p>Frontend Axios interceptors show requests leaving React and responses returning. Express middleware records the server-side request, status and timing.</p></div>
            <div className="metric-row"><div className="metric-card"><span>Frontend events</span><strong>{clientLogs.length}</strong><small>Axios request / response events</small></div><div className="metric-card"><span>Backend events</span><strong>{backendLogs.length}</strong><small>Express server logs</small></div><div className="metric-card"><span>Latest request</span><strong>{backendLogs[0]?.method || '—'}</strong><small>{backendLogs[0]?.path || 'No activity yet'}</small></div></div>
            <div className="log-grid"><section className="card log-card"><div className="table-toolbar"><div><span className="section-label">FRONTEND</span><h3>Axios traffic</h3></div></div><div className="log-list">{clientLogs.map((log, index) => <div className="log-line" key={`${log.requestId}-${index}`}><span className="log-time">{new Date(log.timestamp).toLocaleTimeString()}</span><span className="log-method">{log.method}</span><div className="log-main"><strong>{log.path}</strong><span>{log.direction} · {log.requestId}{log.bodySummary ? ` · ${log.bodySummary}` : ''}</span></div><span className={`status ${statusClass(log.status)}`}>{log.status}</span></div>)}{clientLogs.length === 0 && <div className="empty-state">Waiting for frontend requests.</div>}</div></section><section className="card log-card"><div className="table-toolbar"><div><span className="section-label">BACKEND</span><h3>Express traffic</h3></div></div><div className="log-list">{backendLogs.map((log) => <div className="log-line" key={log.requestId}><span className="log-time">{new Date(log.timestamp).toLocaleTimeString()}</span><span className="log-method">{log.method}</span><div className="log-main"><strong>{log.path}</strong><span>{log.requestId} · {log.durationMs}ms{log.requestSummary ? ` · ${log.requestSummary}` : ''}</span></div><span className={`status ${statusClass(log.status)}`}>{log.status}</span></div>)}{backendLogs.length === 0 && <div className="empty-state">Waiting for backend requests.</div>}</div></section></div>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
