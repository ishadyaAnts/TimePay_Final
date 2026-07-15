const pool = require('../config/database');

class Payment {
  static async create(paymentData) {
    const {
      payroll_id, employee_id, branch_id, amount, currency, payment_method,
      payment_gateway, transaction_id, reference, bank_account_name, bank_account_number,
      bank_name, bank_branch, bank_routing_number, gateway_transaction_id, gateway_status,
      gateway_response_code, gateway_response_message, gateway_raw_response, status,
      processed_at, completed_at, failed_at, failure_reason, processed_by, approved_by,
      approval_date, notes, attachments, metadata_ip_address, metadata_user_agent, metadata_device_info
    } = paymentData;

    const [result] = await pool.query(
      `INSERT INTO payments (
        payroll_id, employee_id, branch_id, amount, currency, payment_method,
        payment_gateway, transaction_id, reference, bank_account_name, bank_account_number,
        bank_name, bank_branch, bank_routing_number, gateway_transaction_id, gateway_status,
        gateway_response_code, gateway_response_message, gateway_raw_response, status,
        processed_at, completed_at, failed_at, failure_reason, processed_by, approved_by,
        approval_date, notes, attachments, metadata_ip_address, metadata_user_agent, metadata_device_info
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payroll_id, employee_id, branch_id, amount, currency || 'LKR', payment_method,
        payment_gateway, transaction_id, reference, bank_account_name, bank_account_number,
        bank_name, bank_branch, bank_routing_number, gateway_transaction_id, gateway_status,
        gateway_response_code, gateway_response_message, JSON.stringify(gateway_raw_response), status || 'pending',
        processed_at, completed_at, failed_at, failure_reason, processed_by, approved_by,
        approval_date, notes, JSON.stringify(attachments || []), metadata_ip_address, metadata_user_agent, metadata_device_info
      ]
    );

    return this.findById(result.insertId);
  }

  static async findById(id) {
    const [rows] = await pool.query('SELECT * FROM payments WHERE id = ?', [id]);
    const payment = rows[0] || null;
    if (payment) {
      if (payment.gateway_raw_response) payment.gateway_raw_response = JSON.parse(payment.gateway_raw_response);
      if (payment.attachments) payment.attachments = JSON.parse(payment.attachments);
    }
    return payment;
  }

  static async findByPayroll(payrollId) {
    const [rows] = await pool.query('SELECT * FROM payments WHERE payroll_id = ?', [payrollId]);
    const payment = rows[0] || null;
    if (payment) {
      if (payment.gateway_raw_response) payment.gateway_raw_response = JSON.parse(payment.gateway_raw_response);
      if (payment.attachments) payment.attachments = JSON.parse(payment.attachments);
    }
    return payment;
  }

  static async findAll(filters = {}) {
    let query = 'SELECT * FROM payments WHERE 1=1';
    const params = [];

    if (filters.payroll_id) {
      query += ' AND payroll_id = ?';
      params.push(filters.payroll_id);
    }

    if (filters.employee_id) {
      query += ' AND employee_id = ?';
      params.push(filters.employee_id);
    }

    if (filters.branch_id) {
      query += ' AND branch_id = ?';
      params.push(filters.branch_id);
    }

    if (filters.status) {
      query += ' AND status = ?';
      params.push(filters.status);
    }

    if (filters.payment_method) {
      query += ' AND payment_method = ?';
      params.push(filters.payment_method);
    }

    if (filters.transaction_id) {
      query += ' AND transaction_id = ?';
      params.push(filters.transaction_id);
    }

    if (filters.start_date && filters.end_date) {
      query += ' AND created_at BETWEEN ? AND ?';
      params.push(filters.start_date, filters.end_date);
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
    return rows.map(row => {
      if (row.gateway_raw_response) row.gateway_raw_response = JSON.parse(row.gateway_raw_response);
      if (row.attachments) row.attachments = JSON.parse(row.attachments);
      return row;
    });
  }

  static async update(id, updateData) {
    const updates = [];
    const params = [];

    if (updateData.status) {
      updates.push('status = ?');
      params.push(updateData.status);
    }

    if (updateData.processed_at !== undefined) {
      updates.push('processed_at = ?');
      params.push(updateData.processed_at);
    }

    if (updateData.completed_at !== undefined) {
      updates.push('completed_at = ?');
      params.push(updateData.completed_at);
    }

    if (updateData.failed_at !== undefined) {
      updates.push('failed_at = ?');
      params.push(updateData.failed_at);
    }

    if (updateData.failure_reason !== undefined) {
      updates.push('failure_reason = ?');
      params.push(updateData.failure_reason);
    }

    if (updateData.processed_by !== undefined) {
      updates.push('processed_by = ?');
      params.push(updateData.processed_by);
    }

    if (updateData.approved_by !== undefined) {
      updates.push('approved_by = ?');
      params.push(updateData.approved_by);
    }

    if (updateData.approval_date !== undefined) {
      updates.push('approval_date = ?');
      params.push(updateData.approval_date);
    }

    if (updateData.notes !== undefined) {
      updates.push('notes = ?');
      params.push(updateData.notes);
    }

    if (updateData.attachments !== undefined) {
      updates.push('attachments = ?');
      params.push(JSON.stringify(updateData.attachments));
    }

    if (updateData.gateway_transaction_id !== undefined) {
      updates.push('gateway_transaction_id = ?');
      params.push(updateData.gateway_transaction_id);
    }

    if (updateData.gateway_status !== undefined) {
      updates.push('gateway_status = ?');
      params.push(updateData.gateway_status);
    }

    if (updateData.gateway_response_code !== undefined) {
      updates.push('gateway_response_code = ?');
      params.push(updateData.gateway_response_code);
    }

    if (updateData.gateway_response_message !== undefined) {
      updates.push('gateway_response_message = ?');
      params.push(updateData.gateway_response_message);
    }

    if (updateData.gateway_raw_response !== undefined) {
      updates.push('gateway_raw_response = ?');
      params.push(JSON.stringify(updateData.gateway_raw_response));
    }

    if (updates.length === 0) return null;

    params.push(id);
    await pool.query(`UPDATE payments SET ${updates.join(', ')} WHERE id = ?`, params);

    return this.findById(id);
  }

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM payments WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async approve(id, approvedBy) {
    return this.update(id, {
      status: 'completed',
      approved_by: approvedBy,
      approval_date: new Date(),
      completed_at: new Date()
    });
  }

  static async fail(id, failureReason) {
    return this.update(id, {
      status: 'failed',
      failure_reason: failureReason,
      failed_at: new Date()
    });
  }

  static async cancel(id) {
    return this.update(id, { status: 'cancelled' });
  }

  static async process(id, processedBy) {
    return this.update(id, {
      status: 'processing',
      processed_by: processedBy,
      processed_at: new Date()
    });
  }

  static async getEmployeePayments(employeeId, limit = 20) {
    return this.findAll({ employee_id: employeeId, limit });
  }

  static async getBranchPayments(branchId, filters = {}) {
    return this.findAll({ ...filters, branch_id: branchId });
  }

  static async getPaymentsByStatus(status, filters = {}) {
    return this.findAll({ ...filters, status });
  }
}

module.exports = Payment;