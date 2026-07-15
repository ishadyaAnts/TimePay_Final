const formatEmployee = require('./formatEmployee');

const formatAttendance = (row, employeeRow = null) => {
  if (!row) return null;

  const employee = employeeRow ? formatEmployee(employeeRow) : null;

  return {
    id: row.id,
    employeeId: row.employee_id,
    employee,
    branchId: row.branch_id,
    date: row.date,
    clockIn: row.clock_in,
    clockOut: row.clock_out,
    breakTime: row.break_time,
    regularHours: Number(row.regular_hours || 0),
    overtimeHours: Number(row.overtime_hours || 0),
    lateMinutes: row.late_minutes,
    earlyLeaveMinutes: row.early_leave_minutes,
    status: row.status,
    workType: row.work_type,
    notes: row.notes,
    totalHours: Number(row.totalHours ?? row.regular_hours ?? 0)
  };
};

module.exports = formatAttendance;
