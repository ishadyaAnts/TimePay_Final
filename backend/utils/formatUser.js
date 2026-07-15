const Employee = require('../models/Employee');
const formatEmployee = require('./formatEmployee');

const VALID_ROLES = [
  'admin', 'owner', 'accountant', 'hr_manager', 'branch_manager', 'supervisor', 'employee'
];

const formatUser = async (userRow) => {
  if (!userRow) return null;

  let employee = null;
  if (userRow.employee_id) {
    const employeeRow = userRow.employee
      ? userRow.employee
      : await Employee.findById(userRow.employee_id);
    employee = formatEmployee(employeeRow);
  }

  return {
    id: userRow.id,
    email: userRow.email,
    role: userRow.role,
    isActive: Boolean(userRow.is_active),
    lastLogin: userRow.last_login,
    createdAt: userRow.created_at,
    employee
  };
};

module.exports = { formatUser, VALID_ROLES };
