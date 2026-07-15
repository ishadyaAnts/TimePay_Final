const moment = require('moment');
const Payroll = require('../models/Payroll');

const countUnmarkedWeekdays = (attendance, month, year) => {
  const monthStart = moment(`${year}-${String(month).padStart(2, '0')}`, 'YYYY-MM').startOf('month');
  const monthEnd = monthStart.clone().endOf('month');
  const recordedDates = new Set(
    attendance.map((a) => moment(a.date).format('YYYY-MM-DD'))
  );

  let unmarked = 0;
  const cursor = monthStart.clone();
  while (cursor.isSameOrBefore(monthEnd, 'day')) {
    if (cursor.isoWeekday() <= 5 && !recordedDates.has(cursor.format('YYYY-MM-DD'))) {
      unmarked += 1;
    }
    cursor.add(1, 'day');
  }
  return unmarked;
};

const buildPayrollData = (employee, attendance, month, year, bonus = 0) => {
  const workingDays = moment(`${year}-${String(month).padStart(2, '0')}`, 'YYYY-MM').daysInMonth();
  const presentDays = attendance.filter((a) => a.status === 'present').length;
  const explicitAbsentDays = attendance.filter((a) => a.status === 'absent').length;
  const unmarkedDays = countUnmarkedWeekdays(attendance, month, year);
  const absentDays = explicitAbsentDays + unmarkedDays;
  const leaveDays = attendance.filter((a) => a.status === 'on-leave').length;
  const holidays = attendance.filter((a) => a.status === 'holiday').length;
  const weekends = attendance.filter((a) => a.status === 'weekend').length;

  const regularHours = attendance.reduce((sum, a) => sum + Number(a.regular_hours || 0), 0);
  const overtimeHours = attendance.reduce((sum, a) => sum + Number(a.overtime_hours || 0), 0);
  const lateMinutes = attendance.reduce((sum, a) => sum + Number(a.late_minutes || 0), 0);
  const earlyLeaveMinutes = attendance.reduce((sum, a) => sum + Number(a.early_leave_minutes || 0), 0);

  const baseSalary = Number(employee.base_salary || 0);
  const hoursPerDay = Number(employee.working_hours_per_day || 8);
  const dailyRate = workingDays > 0 ? baseSalary / workingDays : 0;
  const hourlyRate = workingDays > 0 ? baseSalary / (workingDays * hoursPerDay) : 0;

  const paidDays = presentDays + leaveDays;
  const earnedBase = dailyRate * paidDays;
  const absentDeduction = dailyRate * absentDays;
  const overtimeAmount = overtimeHours * hourlyRate * Number(employee.overtime_rate || 1.5);
  const lateDeductionAmount = (lateMinutes / 60) * hourlyRate;
  const earlyLeaveDeductionAmount = (earlyLeaveMinutes / 60) * hourlyRate;

  const salaryInput = {
    base_salary: earnedBase,
    allowances: [],
    deductions: [],
    bonus: Number(bonus || 0),
    overtime_amount: overtimeAmount,
    epf_employee_percentage: Number(employee.epf_employee_contribution || 8),
    epf_employer_percentage: Number(employee.epf_employer_contribution || 12),
    etf_percentage: Number(employee.etf_contribution || 3),
    late_deduction_amount: lateDeductionAmount,
    early_leave_deduction_amount: earlyLeaveDeductionAmount,
    leave_deduction_amount: absentDeduction,
    tax: 0
  };

  const calculated = Payroll.calculateSalary(salaryInput);

  return {
    employee_id: employee.id,
    branch_id: employee.branch_id,
    month: Number(month),
    year: Number(year),
    base_salary: baseSalary,
    allowances: [],
    deductions: [],
    bonus: Number(bonus || 0),
    overtime_hours: overtimeHours,
    overtime_rate: Number(employee.overtime_rate || 1.5),
    overtime_amount: overtimeAmount,
    epf_employee_percentage: salaryInput.epf_employee_percentage,
    epf_employer_percentage: salaryInput.epf_employer_percentage,
    etf_percentage: salaryInput.etf_percentage,
    working_days: workingDays,
    present_days: presentDays,
    absent_days: absentDays,
    leave_days: leaveDays,
    holidays,
    weekends,
    regular_hours: regularHours,
    late_deduction_minutes: lateMinutes,
    late_deduction_amount: lateDeductionAmount,
    early_leave_deduction_minutes: earlyLeaveMinutes,
    early_leave_deduction_amount: earlyLeaveDeductionAmount,
    leave_deduction_unpaid_days: absentDays,
    leave_deduction_amount: absentDeduction,
    payment_status: 'draft',
    unmarked_days: unmarkedDays,
    ...calculated
  };
};

module.exports = { buildPayrollData, countUnmarkedWeekdays };
