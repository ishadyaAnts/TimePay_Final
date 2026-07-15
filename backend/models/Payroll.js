const pool = require('../config/database');

const parseJsonField = (value, fallback = []) => {
  if (value == null || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

class Payroll {
  static async create(payrollData) {
    const {
      employee_id, branch_id, month, year, base_salary, allowances, deductions,
      bonus, overtime_hours, overtime_rate, overtime_amount,
      epf_employee_contribution, epf_employee_percentage, epf_employer_contribution,
      epf_employer_percentage, epf_total_contribution, etf_employer_contribution, etf_percentage, tax,
      gross_salary, total_deductions, net_salary, payment_status, payment_date,
      payment_method, payment_reference, payslip_url, working_days, present_days,
      absent_days, leave_days, holidays, weekends, regular_hours,
      late_deduction_minutes, late_deduction_amount, early_leave_deduction_minutes,
      early_leave_deduction_amount, leave_deduction_unpaid_days, leave_deduction_amount,
      approved_by, generated_by, notes
    } = payrollData;

    const serializeJson = (value) => {
      if (Array.isArray(value)) return JSON.stringify(value);
      if (typeof value === 'string') return value;
      return JSON.stringify(value || []);
    };

    const [result] = await pool.query(
      `INSERT INTO payrolls (
        employee_id, branch_id, month, year, base_salary, allowances, deductions,
        bonus, overtime_hours, overtime_rate, overtime_amount,
        epf_employee_contribution, epf_employee_percentage, epf_employer_contribution,
        epf_employer_percentage, epf_total_contribution, etf_employer_contribution, etf_percentage, tax,
        gross_salary, total_deductions, net_salary, payment_status, payment_date,
        payment_method, payment_reference, payslip_url, working_days, present_days,
        absent_days, leave_days, holidays, weekends, regular_hours,
        late_deduction_minutes, late_deduction_amount, early_leave_deduction_minutes,
        early_leave_deduction_amount, leave_deduction_unpaid_days, leave_deduction_amount,
        approved_by, generated_by, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employee_id, branch_id, month, year, base_salary, serializeJson(allowances), serializeJson(deductions),
        bonus || 0, overtime_hours || 0, overtime_rate || 1.5, overtime_amount || 0,
        epf_employee_contribution || 0, epf_employee_percentage || 8, epf_employer_contribution || 0,
        epf_employer_percentage || 12, epf_total_contribution || 0, etf_employer_contribution || 0, etf_percentage || 3, tax || 0,
        gross_salary || 0, total_deductions || 0, net_salary || 0, payment_status || 'draft', payment_date,
        payment_method || 'bank_transfer', payment_reference, payslip_url, working_days, present_days,
        absent_days, leave_days, holidays, weekends, regular_hours,
        late_deduction_minutes || 0, late_deduction_amount || 0, early_leave_deduction_minutes || 0,
        early_leave_deduction_amount || 0, leave_deduction_unpaid_days || 0, leave_deduction_amount || 0,
        approved_by, generated_by, notes
      ]
    );

    return this.findById(result.insertId);
  }

  static async findById(id) {
    const [rows] = await pool.query('SELECT * FROM payrolls WHERE id = ?', [id]);
    const payroll = rows[0] || null;
    if (payroll) {
      payroll.allowances = parseJsonField(payroll.allowances);
      payroll.deductions = parseJsonField(payroll.deductions);
    }
    return payroll;
  }

  static async findByEmployeeMonthYear(employeeId, month, year) {
    const [rows] = await pool.query(
      'SELECT * FROM payrolls WHERE employee_id = ? AND month = ? AND year = ?',
      [employeeId, month, year]
    );
    const payroll = rows[0] || null;
    if (payroll) {
      payroll.allowances = parseJsonField(payroll.allowances);
      payroll.deductions = parseJsonField(payroll.deductions);
    }
    return payroll;
  }

  static async findAll(filters = {}) {
    let query = 'SELECT * FROM payrolls WHERE 1=1';
    const params = [];

    if (filters.employee_id) {
      query += ' AND employee_id = ?';
      params.push(filters.employee_id);
    }

    if (filters.branch_id) {
      query += ' AND branch_id = ?';
      params.push(filters.branch_id);
    }

    if (filters.month) {
      query += ' AND month = ?';
      params.push(filters.month);
    }

    if (filters.year) {
      query += ' AND year = ?';
      params.push(filters.year);
    }

    if (filters.payment_status) {
      query += ' AND payment_status = ?';
      params.push(filters.payment_status);
    }

    if (filters.start_date && filters.end_date) {
      query += ' AND payment_date BETWEEN ? AND ?';
      params.push(filters.start_date, filters.end_date);
    }

    query += ' ORDER BY year DESC, month DESC, created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    if (filters.offset) {
      query += ' OFFSET ?';
      params.push(filters.offset);
    }

    const [rows] = await pool.query(query, params);
    return rows.map(row => {
      row.allowances = parseJsonField(row.allowances);
      row.deductions = parseJsonField(row.deductions);
      return row;
    });
  }

  static async update(id, updateData) {
    const updates = [];
    const params = [];

    if (updateData.base_salary !== undefined) {
      updates.push('base_salary = ?');
      params.push(updateData.base_salary);
    }

    if (updateData.allowances !== undefined) {
      updates.push('allowances = ?');
      params.push(JSON.stringify(updateData.allowances));
    }

    if (updateData.deductions !== undefined) {
      updates.push('deductions = ?');
      params.push(JSON.stringify(updateData.deductions));
    }

    if (updateData.bonus !== undefined) {
      updates.push('bonus = ?');
      params.push(updateData.bonus);
    }

    if (updateData.overtime_hours !== undefined) {
      updates.push('overtime_hours = ?');
      params.push(updateData.overtime_hours);
    }

    if (updateData.overtime_rate !== undefined) {
      updates.push('overtime_rate = ?');
      params.push(updateData.overtime_rate);
    }

    if (updateData.overtime_amount !== undefined) {
      updates.push('overtime_amount = ?');
      params.push(updateData.overtime_amount);
    }

    if (updateData.epf_employee_contribution !== undefined) {
      updates.push('epf_employee_contribution = ?');
      params.push(updateData.epf_employee_contribution);
    }

    if (updateData.epf_employee_percentage !== undefined) {
      updates.push('epf_employee_percentage = ?');
      params.push(updateData.epf_employee_percentage);
    }

    if (updateData.epf_employer_contribution !== undefined) {
      updates.push('epf_employer_contribution = ?');
      params.push(updateData.epf_employer_contribution);
    }

    if (updateData.epf_employer_percentage !== undefined) {
      updates.push('epf_employer_percentage = ?');
      params.push(updateData.epf_employer_percentage);
    }

    if (updateData.epf_total_contribution !== undefined) {
      updates.push('epf_total_contribution = ?');
      params.push(updateData.epf_total_contribution);
    }

    if (updateData.etf_employer_contribution !== undefined) {
      updates.push('etf_employer_contribution = ?');
      params.push(updateData.etf_employer_contribution);
    }

    if (updateData.etf_percentage !== undefined) {
      updates.push('etf_percentage = ?');
      params.push(updateData.etf_percentage);
    }

    if (updateData.tax !== undefined) {
      updates.push('tax = ?');
      params.push(updateData.tax);
    }

    if (updateData.gross_salary !== undefined) {
      updates.push('gross_salary = ?');
      params.push(updateData.gross_salary);
    }

    if (updateData.total_deductions !== undefined) {
      updates.push('total_deductions = ?');
      params.push(updateData.total_deductions);
    }

    if (updateData.net_salary !== undefined) {
      updates.push('net_salary = ?');
      params.push(updateData.net_salary);
    }

    if (updateData.payment_status) {
      updates.push('payment_status = ?');
      params.push(updateData.payment_status);
    }

    if (updateData.payment_date !== undefined) {
      updates.push('payment_date = ?');
      params.push(updateData.payment_date);
    }

    if (updateData.payment_method) {
      updates.push('payment_method = ?');
      params.push(updateData.payment_method);
    }

    if (updateData.payment_reference !== undefined) {
      updates.push('payment_reference = ?');
      params.push(updateData.payment_reference);
    }

    if (updateData.payslip_url !== undefined) {
      updates.push('payslip_url = ?');
      params.push(updateData.payslip_url);
    }

    if (updateData.working_days !== undefined) {
      updates.push('working_days = ?');
      params.push(updateData.working_days);
    }

    if (updateData.present_days !== undefined) {
      updates.push('present_days = ?');
      params.push(updateData.present_days);
    }

    if (updateData.absent_days !== undefined) {
      updates.push('absent_days = ?');
      params.push(updateData.absent_days);
    }

    if (updateData.leave_days !== undefined) {
      updates.push('leave_days = ?');
      params.push(updateData.leave_days);
    }

    if (updateData.holidays !== undefined) {
      updates.push('holidays = ?');
      params.push(updateData.holidays);
    }

    if (updateData.weekends !== undefined) {
      updates.push('weekends = ?');
      params.push(updateData.weekends);
    }

    if (updateData.regular_hours !== undefined) {
      updates.push('regular_hours = ?');
      params.push(updateData.regular_hours);
    }

    if (updateData.overtime_hours_field !== undefined) {
      updates.push('overtime_hours = ?');
      params.push(updateData.overtime_hours_field);
    }

    if (updateData.late_deduction_minutes !== undefined) {
      updates.push('late_deduction_minutes = ?');
      params.push(updateData.late_deduction_minutes);
    }

    if (updateData.late_deduction_amount !== undefined) {
      updates.push('late_deduction_amount = ?');
      params.push(updateData.late_deduction_amount);
    }

    if (updateData.early_leave_deduction_minutes !== undefined) {
      updates.push('early_leave_deduction_minutes = ?');
      params.push(updateData.early_leave_deduction_minutes);
    }

    if (updateData.early_leave_deduction_amount !== undefined) {
      updates.push('early_leave_deduction_amount = ?');
      params.push(updateData.early_leave_deduction_amount);
    }

    if (updateData.leave_deduction_unpaid_days !== undefined) {
      updates.push('leave_deduction_unpaid_days = ?');
      params.push(updateData.leave_deduction_unpaid_days);
    }

    if (updateData.leave_deduction_amount !== undefined) {
      updates.push('leave_deduction_amount = ?');
      params.push(updateData.leave_deduction_amount);
    }

    if (updateData.approved_by !== undefined) {
      updates.push('approved_by = ?');
      params.push(updateData.approved_by);
    }

    if (updateData.generated_by !== undefined) {
      updates.push('generated_by = ?');
      params.push(updateData.generated_by);
    }

    if (updateData.notes !== undefined) {
      updates.push('notes = ?');
      params.push(updateData.notes);
    }

    if (updates.length === 0) return null;

    params.push(id);
    await pool.query(`UPDATE payrolls SET ${updates.join(', ')} WHERE id = ?`, params);

    return this.findById(id);
  }

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM payrolls WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static calculateSalary(payrollData) {
    const { base_salary, allowances, deductions, bonus, overtime_amount } = payrollData;

    // Calculate allowances
    let totalAllowances = 0;
    if (allowances && Array.isArray(allowances)) {
      allowances.forEach(allowance => {
        if (allowance.type === 'percentage') {
          allowance.calculatedAmount = (base_salary * allowance.amount) / 100;
        } else {
          allowance.calculatedAmount = allowance.amount;
        }
        totalAllowances += allowance.calculatedAmount;
      });
    }

    // Calculate gross salary
    const grossSalary = base_salary + totalAllowances + (bonus || 0) + (overtime_amount || 0);

    // Calculate EPF (on basic salary + allowances)
    const epfBase = base_salary + totalAllowances;
    const epfEmployeePercentage = payrollData.epf_employee_percentage || 8;
    const epfEmployerPercentage = payrollData.epf_employer_percentage || 12;
    const epfEmployeeContribution = (epfBase * epfEmployeePercentage) / 100;
    const epfEmployerContribution = (epfBase * epfEmployerPercentage) / 100;
    const epfTotalContribution = epfEmployeeContribution + epfEmployerContribution;

    // Calculate ETF (employer only)
    const etfPercentage = payrollData.etf_percentage || 3;
    const etfEmployerContribution = (epfBase * etfPercentage) / 100;

    // Calculate deductions
    let totalDeductions = epfEmployeeContribution;
    if (deductions && Array.isArray(deductions)) {
      deductions.forEach(deduction => {
        if (deduction.type === 'percentage') {
          deduction.calculatedAmount = (base_salary * deduction.amount) / 100;
        } else {
          deduction.calculatedAmount = deduction.amount;
        }
        totalDeductions += deduction.calculatedAmount;
      });
    }

    // Add other deductions
    if (payrollData.late_deduction_amount) totalDeductions += payrollData.late_deduction_amount;
    if (payrollData.early_leave_deduction_amount) totalDeductions += payrollData.early_leave_deduction_amount;
    if (payrollData.leave_deduction_amount) totalDeductions += payrollData.leave_deduction_amount;

    totalDeductions += payrollData.tax || 0;

    // Calculate net salary
    const netSalary = grossSalary - totalDeductions;

    return {
      gross_salary: grossSalary,
      total_deductions: totalDeductions,
      net_salary: netSalary,
      epf_employee_contribution: epfEmployeeContribution,
      epf_employer_contribution: epfEmployerContribution,
      epf_total_contribution: epfTotalContribution,
      etf_employer_contribution: etfEmployerContribution
    };
  }

  static async getPayrollByMonthYear(month, year, branchId = null) {
    const filters = { month, year };
    if (branchId) filters.branch_id = branchId;
    return this.findAll(filters);
  }

  static async getEmployeePayrollHistory(employeeId, limit = 12) {
    return this.findAll({ employee_id: employeeId, limit });
  }
}

module.exports = Payroll;