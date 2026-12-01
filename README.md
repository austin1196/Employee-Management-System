# Employee Operations CRUD — 3-Table Business UI

Stack:
- React + Vite frontend
- Node.js + Express backend
- MySQL database
- Axios for frontend ↔ backend HTTP communication

## Database model
Exactly three related tables are used:

1. `employees` — employee ID, employee code, status and audit timestamps.
2. `employee_personal` — name, email, phone, address and emergency information.
3. `employee_employment` — department, role, level, salary, employment type and work information.

`employee_id` is the common primary/foreign key, so one employee is represented across all three tables.

## CRUD behavior
- Add: one form creates all three rows inside a MySQL transaction.
- Update: one operation updates the employee's linked rows inside a MySQL transaction.
- Delete: deleting `employees.employee_id` cascades to the linked personal/employment rows.
- Employee IDs are 1–100 and new IDs follow ascending order after the current highest ID. A deleted highest ID can become available again because the next ID is derived from the current database state.

## Live Database page
The page has two views:

### 1. Live Database
A joined view from the real MySQL database, automatically refreshed every 3 seconds through the API.

### 2. Custom View
The frontend loads a whitelist of available columns from all three tables. The user can:
- add columns one by one from a dropdown
- mark multiple selected columns and remove them together
- remove one column using its `×`
- clear all selected columns
- choose ascending or descending sorting by any selected column
- add multiple filters from any available field across all three tables
- choose `AND` / `OR` connectors between filters
- use text operators such as equals, contains, starts with and ends with
- use number/date comparisons such as `>`, `<`, `>=`, `<=`
- use `is empty` / `is not empty`
- remove one filter, multiple selected filters, or clear all filters

Every custom-view change is sent as JSON to `POST /api/database/custom` with the selected columns, filters and sort state. The backend validates the column allow-list, operator allow-list and values, builds the SQL structure, and sends filter values separately as parameters to MySQL. No employee data cache is required.

## Logs
The Activity Logs page shows:
- Axios frontend request/response events
- Express backend request logs
- request ID, endpoint, status and duration
- a safe request summary for custom-view selections/filter count/sort state (no employee payload is dumped into the log)

Backend logs are kept in memory for development and reset when the server restarts.

## Setup
1. Run `database.sql` in MySQL Workbench.
2. Copy `backend/.env.example` to `backend/.env` and set the MySQL password.
3. In `backend`, run `npm install` and `npm run dev`.
4. In `frontend`, run `npm install` and `npm run dev`.
5. Open the Vite URL shown in the terminal, normally `http://localhost:5173`.

## Useful API routes
- `GET /api/database/live`
- `GET /api/database/columns`
- `POST /api/database/custom`
- Legacy-compatible `GET /api/database/custom?columns=employee_id,full_name,department,salary&sortBy=salary&direction=desc`
- `GET /api/employees/search?q=Sales`
- `POST /api/employees`
- `PUT /api/employees/:id`
- `DELETE /api/employees/:id`
- `GET /api/logs`

## Example dynamic filter request
If the user selects Employee ID, Name, Department and Salary, then adds `Department = Sales`, `Salary > 50000`, `Level = Senior`, and sorts salary descending, the frontend sends a request conceptually like:

```json
{
  "columns": ["employee_id", "full_name", "department", "salary"],
  "filters": [
    {"column": "department", "operator": "=", "value": "Sales"},
    {"column": "salary", "operator": ">", "value": 50000},
    {"column": "level", "operator": "=", "value": "Senior"}
  ],
  "sortBy": "salary",
  "direction": "desc"
}
```

The backend translates that into a parameterized SQL statement with the appropriate JOINs, WHERE clauses and ORDER BY. The filter values are bound separately rather than concatenated into raw SQL.

## Example custom SQL generated conceptually
If the user selects Employee ID, Name, Department and Salary and sorts salary descending, the backend executes the equivalent of:

```sql
SELECT
  e.employee_id,
  p.full_name,
  em.department,
  em.salary
FROM employees e
JOIN employee_personal p ON p.employee_id = e.employee_id
JOIN employee_employment em ON em.employee_id = e.employee_id
ORDER BY em.salary DESC;
```
