import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:5000/api',
  headers: { 'Content-Type': 'application/json' }
});

const clientEvents = [];
const subscribers = new Set();

function summarizeBody(data) {
  if (!data || typeof data !== 'object') return null;
  if (Array.isArray(data.columns) || Array.isArray(data.filters)) {
    const filterCount = Array.isArray(data.filters) ? data.filters.reduce((count, group) => count + (Array.isArray(group?.conditions) ? group.conditions.length : 0), 0) : 0;
    return `columns=${Array.isArray(data.columns) ? data.columns.join(',') : ''}; filters=${filterCount}; sort=${data.sortBy || ''} ${data.direction || ''}`;
  }
  return null;
}

function publish(event) {
  // Do not record the request used to retrieve activity logs.
  if (event.path?.includes('/api/logs')) {
    return;
  }

  clientEvents.unshift(event);
  subscribers.forEach((subscriber) => subscriber([...clientEvents]));
}

api.interceptors.request.use((config) => {
  const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  config.metadata = { startedAt: performance.now(), requestId };
  config.headers['X-Request-ID'] = requestId;

  // Do not show the log-fetching request in the Axios activity list.
  if (config.url !== '/logs') {
    publish({
      direction: 'frontend → backend',
      timestamp: new Date().toISOString(),
      requestId,
      method: String(config.method || 'GET').toUpperCase(),
      path: `${config.baseURL}${config.url}${config.params ? `?${new URLSearchParams(config.params).toString()}` : ''}`,
      status: 'pending',
      durationMs: null,
      bodySummary: summarizeBody(config.data)
    });
  }

  return config;
});

api.interceptors.response.use(
  (response) => {
    const startedAt = response.config.metadata?.startedAt || performance.now();
    publish({
      direction: 'backend → frontend',
      timestamp: new Date().toISOString(),
      requestId: response.config.metadata?.requestId || 'unknown',
      method: String(response.config.method || 'GET').toUpperCase(),
      path: `${response.config.baseURL}${response.config.url}${response.config.params ? `?${new URLSearchParams(response.config.params).toString()}` : ''}`,
      status: response.status,
      durationMs: Math.round(performance.now() - startedAt),
      bodySummary: summarizeBody(response.config.data)
    });
    return response;
  },
  (error) => {
    const config = error.config || {};
    const startedAt = config.metadata?.startedAt || performance.now();
    publish({
      direction: 'backend → frontend',
      timestamp: new Date().toISOString(),
      requestId: config.metadata?.requestId || 'unknown',
      method: String(config.method || 'GET').toUpperCase(),
      path: `${config.baseURL || ''}${config.url || ''}${config.params ? `?${new URLSearchParams(config.params).toString()}` : ''}`,
      status: error.response?.status || 'network error',
      durationMs: Math.round(performance.now() - startedAt),
      bodySummary: summarizeBody(config.data)
    });
    return Promise.reject(error);
  }
);

export const subscribeToClientEvents = (subscriber) => {
  subscribers.add(subscriber);
  subscriber([...clientEvents]);
  return () => subscribers.delete(subscriber);
};

export const getEmployees = () => api.get('/database/live');
export const getDatabaseColumns = () => api.get('/database/columns');
export const getCustomView = (columns, filters, sortBy, direction) => api.post('/database/custom', {
  columns,
  filters,
  sortBy,
  direction
});
export const searchEmployees = (q) => api.get('/employees/search', { params: { q } });
export const getEmployeeById = (id) => api.get(`/employees/${id}`);
export const getNextEmployeeId = () => api.get('/employees/next-id');
export const getBackendLogs = () => api.get('/logs');
export const createEmployee = (employee) => api.post('/employees', employee);
export const updateEmployee = (id, employee) => api.put(`/employees/${id}`, employee);
export const deleteEmployee = (id) => api.delete(`/employees/${id}`);

export default api;
