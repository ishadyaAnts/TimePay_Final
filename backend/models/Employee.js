const pool = require('../config/database');

class Employee {
  static async create(employeeData) {
    const {
      employee_id, first_name, last_name, date_of_birth, gender, marital_status, nationality,
      address_street, address_city, address_state, address_country, address_zip_code, phone,
      emergency_contact_name, emergency_contact_relationship, emergency_contact_phone,
      position, department, branch_id, joining_date, employment_type, work_location, manager_id,
      status, probation_end_date, contract_end_date, experience_years, salary_level,
      overtime_rate, working_hours_per_day, base_salary, currency, pay_frequency,
      epf_employee_contribution, epf_employer_contribution, etf_contribution,
      bank_account_name, bank_account_number, bank_name, bank_branch, bank_ifsc_code,
      leave_balance_annual, leave_balance_sick, leave_balance_casual, leave_balance_personal,
      leave_balance_maternity, leave_balance_paternity, leave_balance_unpaid, user_id
    } = employeeData;

    const [result] = await pool.query(
      `INSERT INTO employees (
        employee_id, first_name, last_name, date_of_birth, gender, marital_status, nationality,
        address_street, address_city, address_state, address_country, address_zip_code, phone,
        emergency_contact_name, emergency_contact_relationship, emergency_contact_phone,
        position, department, branch_id, joining_date, employment_type, work_location, manager_id,
        status, probation_end_date, contract_end_date, experience_years, salary_level,
        overtime_rate, working_hours_per_day, base_salary, currency, pay_frequency,
        epf_employee_contribution, epf_employer_contribution, etf_contribution,
        bank_account_name, bank_account_number, bank_name, bank_branch, bank_ifsc_code,
        leave_balance_annual, leave_balance_sick, leave_balance_casual, leave_balance_personal,
        leave_balance_maternity, leave_balance_paternity, leave_balance_unpaid, user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employee_id, first_name, last_name, date_of_birth, gender, marital_status, nationality,
        address_street, address_city, address_state, address_country, address_zip_code, phone,
        emergency_contact_name, emergency_contact_relationship, emergency_contact_phone,
        position, department, branch_id, joining_date, employment_type, work_location, manager_id,
        status || 'active', probation_end_date, contract_end_date, experience_years, salary_level,
        overtime_rate || 1.5, working_hours_per_day || 8, base_salary, currency || 'LKR', pay_frequency || 'monthly',
        epf_employee_contribution || 8, epf_employer_contribution || 12, etf_contribution || 3,
        bank_account_name, bank_account_number, bank_name, bank_branch, bank_ifsc_code,
        leave_balance_annual || 21, leave_balance_sick || 10, leave_balance_casual || 7, leave_balance_personal || 5,
        leave_balance_maternity || 90, leave_balance_paternity || 15, leave_balance_unpaid || 0, user_id
      ]
    );

    return this.findById(result.insertId);
  }

  static async findById(id) {
    const [rows] = await pool.query('SELECT * FROM employees WHERE id = ?', [id]);
    return rows[0] || null;
  }

  static async findByEmployeeId(employeeId) {
    const [rows] = await pool.query('SELECT * FROM employees WHERE employee_id = ?', [employeeId]);
    return rows[0] || null;
  }

  static async findAll(filters = {}) {
    let query = 'SELECT * FROM employees WHERE 1=1';
    const params = [];

    if (filters.branch_id) {
      query += ' AND branch_id = ?';
      params.push(filters.branch_id);
    }

    if (filters.department) {
      query += ' AND department = ?';
      params.push(filters.department);
    }

    if (filters.position) {
      query += ' AND position = ?';
      params.push(filters.position);
    }

    if (filters.status) {
      query += ' AND status = ?';
      params.push(filters.status);
    }

    if (filters.employment_type) {
      query += ' AND employment_type = ?';
      params.push(filters.employment_type);
    }

    if (filters.manager_id) {
      query += ' AND manager_id = ?';
      params.push(filters.manager_id);
    }

    if (filters.user_id) {
      query += ' AND user_id = ?';
      params.push(filters.user_id);
    }

    query += ' ORDER BY created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    if (filters.offset) {
      query += ' OFFSET ?';
      params.push(filters.offset);
    }

    const [rows] = await pool.query(query, params);
    return rows;
  }

  static async update(id, updateData) {
    const updates = [];
    const params = [];

    const allowedFields = [
      'first_name', 'last_name', 'date_of_birth', 'gender', 'marital_status', 'nationality',
      'address_street', 'address_city', 'address_state', 'address_country', 'address_zip_code', 'phone',
      'emergency_contact_name', 'emergency_contact_relationship', 'emergency_contact_phone',
      'position', 'department', 'branch_id', 'joining_date', 'employment_type', 'work_location', 'manager_id',
      'status', 'probation_end_date', 'contract_end_date', 'experience_years', 'salary_level',
      'overtime_rate', 'working_hours_per_day', 'base_salary', 'currency', 'pay_frequency',
      'epf_employee_contribution', 'epf_employer_contribution', 'etf_contribution',
      'bank_account_name', 'bank_account_number', 'bank_name', 'bank_branch', 'bank_ifsc_code',
      'leave_balance_annual', 'leave_balance_sick', 'leave_balance_casual', 'leave_balance_personal',
      'leave_balance_maternity', 'leave_balance_paternity', 'leave_balance_unpaid', 'user_id'
    ];

    allowedFields.forEach(field => {
      if (updateData[field] !== undefined) {
        updates.push(`${field} = ?`);
        params.push(updateData[field]);
      }
    });

    if (updates.length === 0) return null;

    params.push(id);
    await pool.query(`UPDATE employees SET ${updates.join(', ')} WHERE id = ?`, params);

    return this.findById(id);
  }

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM employees WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async count(filters = {}) {
    let query = 'SELECT COUNT(*) as count FROM employees WHERE 1=1';
    const params = [];

    if (filters.branch_id) {
      query += ' AND branch_id = ?';
      params.push(filters.branch_id);
    }

    if (filters.status) {
      query += ' AND status = ?';
      params.push(filters.status);
    }

    const [rows] = await pool.query(query, params);
    return rows[0].count;
  }

  static async findByBranch(branchId) {
    const [rows] = await pool.query('SELECT * FROM employees WHERE branch_id = ? AND status = "active"', [branchId]);
    return rows;
  }

  static async findByManager(managerId) {
    const [rows] = await pool.query('SELECT * FROM employees WHERE manager_id = ?', [managerId]);
    return rows;
  }

  get fullName() {
    return `${this.first_name} ${this.last_name}`;
  }
}

module.exports = Employee;