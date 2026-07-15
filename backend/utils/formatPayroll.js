const formatEmployee = require('./formatEmployee');

const parseJsonField = (value, fallback = []) => {
  if (value == null || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const formatPayroll = (row, employeeRow = null) => {
  if (!row) return null;

  const employee = employeeRow ? formatEmployee(employeeRow) : null;

  let allowances = [];
  let deductions = [];
  allowances = parseJsonField(row.allowances);
  deductions = parseJsonField(row.deductions);

  const workingDays = Number(row.working_days || 0);
  const presentDays = Number(row.present_days || 0);
  const leaveDays = Number(row.leave_days || 0);
  const baseSalary = Number(row.base_salary || 0);
  const earnedBase = workingDays > 0 ? (baseSalary / workingDays) * (presentDays + leaveDays) : 0;

  return {
    id: row.id,
    employeeId: row.employee_id,
    employee,
    branchId: row.branch_id,
    earnedBase,
    month: row.month,
    year: row.year,
    baseSalary,
    allowances,
    deductions,
    bonus: Number(row.bonus || 0),
    overtimeHours: Number(row.overtime_hours || 0),
    overtimeRate: Number(row.overtime_rate || 1.5),
    overtimeAmount: Number(row.overtime_amount || 0),
    epfEmployeeContribution: Number(row.epf_employee_contribution || 0),
    epfEmployeePercentage: Number(row.epf_employee_percentage || 8),
    epfEmployerContribution: Number(row.epf_employer_contribution || 0),
    epfEmployerPercentage: Number(row.epf_employer_percentage || 12),
    etfEmployerContribution: Number(row.etf_employer_contribution || 0),
    etfPercentage: Number(row.etf_percentage || 3),
    tax: Number(row.tax || 0),
    grossSalary: Number(row.gross_salary || 0),
    totalDeductions: Number(row.total_deductions || 0),
    netSalary: Number(row.net_salary || 0),
    paymentStatus: row.payment_status,
    workingDays: row.working_days,
    presentDays: row.present_days,
    absentDays: row.absent_days,
    leaveDays: row.leave_days,
    regularHours: Number(row.regular_hours || 0),
    lateDeductionAmount: Number(row.late_deduction_amount || 0),
    earlyLeaveDeductionAmount: Number(row.early_leave_deduction_amount || 0),
    leaveDeductionAmount: Number(row.leave_deduction_amount || 0),
    createdAt: row.created_at
  };
};

const formatPayrolls = async (rows, employeeMap = {}) => {
  const formatted = [];
  for (const row of rows) {
    const employee = row.employee || employeeMap[row.employee_id];
    formatted.push(formatPayroll(row, employee));
  }
  return formatted;
};

module.exports = { formatPayroll, formatPayrolls };
