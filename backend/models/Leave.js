const pool = require('../config/database');

class Leave {
  static async create(leaveData) {
    const {
      employee_id, leave_type, start_date, end_date, reason, status,
      approved_by, rejected_by, approval_date, rejection_date, approval_comments,
      rejection_reason, comments, priority, is_half_day, half_day_period,
      covering_employee_id, created_by, manager_notified, hr_notified
    } = leaveData;

    const [result] = await pool.query(
      `INSERT INTO leaves (
        employee_id, leave_type, start_date, end_date, reason, status,
        approved_by, rejected_by, approval_date, rejection_date, approval_comments,
        rejection_reason, comments, priority, is_half_day, half_day_period,
        covering_employee_id, created_by, manager_notified, hr_notified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employee_id, leave_type, start_date, end_date, reason, status || 'pending',
        approved_by, rejected_by, approval_date, rejection_date, approval_comments,
        rejection_reason, comments, priority || 'medium', is_half_day || false, half_day_period,
        covering_employee_id, created_by || null, manager_notified || false, hr_notified || false
      ]
    );

    return this.findById(result.insertId);
  }

  static async findById(id) {
    const [rows] = await pool.query('SELECT * FROM leaves WHERE id = ?', [id]);
    const leave = rows[0] || null;
    if (leave) {
      leave.numberOfDays = this.calculateNumberOfDays(leave);
      leave.businessDays = this.calculateBusinessDays(leave);
    }
    return leave;
  }

  static async findAll(filters = {}) {
    let query = 'SELECT * FROM leaves WHERE 1=1';
    const params = [];

    if (filters.employee_id) {
      query += ' AND employee_id = ?';
      params.push(filters.employee_id);
    }

    if (filters.leave_type) {
      query += ' AND leave_type = ?';
      params.push(filters.leave_type);
    }

    if (filters.status) {
      query += ' AND status = ?';
      params.push(filters.status);
    }

    if (filters.priority) {
      query += ' AND priority = ?';
      params.push(filters.priority);
    }

    if (filters.start_date && filters.end_date) {
      query += ' AND start_date BETWEEN ? AND ?';
      params.push(filters.start_date, filters.end_date);
    }

    if (filters.approved_by) {
      query += ' AND approved_by = ?';
      params.push(filters.approved_by);
    }

    if (filters.covering_employee_id) {
      query += ' AND covering_employee_id = ?';
      params.push(filters.covering_employee_id);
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
      row.numberOfDays = this.calculateNumberOfDays(row);
      row.businessDays = this.calculateBusinessDays(row);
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

    if (updateData.approved_by !== undefined) {
      updates.push('approved_by = ?');
      params.push(updateData.approved_by);
    }

    if (updateData.rejected_by !== undefined) {
      updates.push('rejected_by = ?');
      params.push(updateData.rejected_by);
    }

    if (updateData.approval_date !== undefined) {
      updates.push('approval_date = ?');
      params.push(updateData.approval_date);
    }

    if (updateData.rejection_date !== undefined) {
      updates.push('rejection_date = ?');
      params.push(updateData.rejection_date);
    }

    if (updateData.approval_comments !== undefined) {
      updates.push('approval_comments = ?');
      params.push(updateData.approval_comments);
    }

    if (updateData.rejection_reason !== undefined) {
      updates.push('rejection_reason = ?');
      params.push(updateData.rejection_reason);
    }

    if (updateData.comments !== undefined) {
      updates.push('comments = ?');
      params.push(updateData.comments);
    }

    if (updateData.priority) {
      updates.push('priority = ?');
      params.push(updateData.priority);
    }

    if (updateData.is_half_day !== undefined) {
      updates.push('is_half_day = ?');
      params.push(updateData.is_half_day);
    }

    if (updateData.half_day_period !== undefined) {
      updates.push('half_day_period = ?');
      params.push(updateData.half_day_period);
    }

    if (updateData.covering_employee_id !== undefined) {
      updates.push('covering_employee_id = ?');
      params.push(updateData.covering_employee_id);
    }

    if (updateData.manager_notified !== undefined) {
      updates.push('manager_notified = ?');
      params.push(updateData.manager_notified);
    }

    if (updateData.hr_notified !== undefined) {
      updates.push('hr_notified = ?');
      params.push(updateData.hr_notified);
    }

    if (updates.length === 0) return null;

    params.push(id);
    await pool.query(`UPDATE leaves SET ${updates.join(', ')} WHERE id = ?`, params);

    return this.findById(id);
  }

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM leaves WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async approve(id, approvedBy, comments) {
    return this.update(id, {
      status: 'approved',
      approved_by: approvedBy,
      approval_date: new Date(),
      approval_comments: comments
    });
  }

  static async reject(id, rejectedBy, reason) {
    return this.update(id, {
      status: 'rejected',
      rejected_by: rejectedBy,
      rejection_date: new Date(),
      rejection_reason: reason
    });
  }

  static async cancel(id) {
    return this.update(id, { status: 'cancelled' });
  }

  static calculateNumberOfDays(leave) {
    if (leave.start_date && leave.end_date) {
      const diff = new Date(leave.end_date) - new Date(leave.start_date);
      let days = Math.ceil(diff / (1000 * 60 * 60 * 24)) + 1;

      if (leave.is_half_day && new Date(leave.start_date).getTime() === new Date(leave.end_date).getTime()) {
        days = 0.5;
      }

      return days;
    }
    return 0;
  }

  static calculateBusinessDays(leave) {
    if (!leave.start_date || !leave.end_date) return 0;

    let count = 0;
    const start = new Date(leave.start_date);
    const end = new Date(leave.end_date);

    while (start <= end) {
      const dayOfWeek = start.getDay();
      if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Not Sunday or Saturday
        count++;
      }
      start.setDate(start.getDate() + 1);
    }

    if (leave.is_half_day && new Date(leave.start_date).getTime() === new Date(leave.end_date).getTime()) {
      count = 0.5;
    }

    return count;
  }

  static async getEmployeeLeaves(employeeId, filters = {}) {
    return this.findAll({ ...filters, employee_id: employeeId });
  }

  static async getPendingLeaves() {
    return this.findAll({ status: 'pending' });
  }

  static async getLeaveStats(employeeId) {
    const leaves = await this.findAll({ employee_id: employeeId });
    const stats = {
      total: leaves.length,
      pending: 0,
      approved: 0,
      rejected: 0,
      cancelled: 0,
      byType: {}
    };

    leaves.forEach(leave => {
      stats[leave.status]++;
      if (!stats.byType[leave.leave_type]) {
        stats.byType[leave.leave_type] = 0;
      }
      stats.byType[leave.leave_type]++;
    });

    return stats;
  }
}

module.exports = Leave;