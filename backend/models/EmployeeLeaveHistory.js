const pool = require('../config/database');
const Leave = require('./Leave');

class EmployeeLeaveHistory {
  static async upsertFromLeave(leave, approvedBy = null) {
    if (!leave?.id) return null;

    const days = leave.is_half_day ? 0.5 : Leave.calculateBusinessDays(leave);
    const [existing] = await pool.query(
      'SELECT id FROM employee_leave_history WHERE leave_id = ?',
      [leave.id]
    );

    if (existing.length > 0) {
      await pool.query(
        `UPDATE employee_leave_history SET
          employee_id = ?, leave_type = ?, start_date = ?, end_date = ?,
          days = ?, status = ?, approved_by = ?, reason = ?
         WHERE leave_id = ?`,
        [
          leave.employee_id,
          leave.leave_type,
          leave.start_date,
          leave.end_date,
          days,
          leave.status,
          approvedBy,
          leave.reason,
          leave.id
        ]
      );
      const [rows] = await pool.query('SELECT * FROM employee_leave_history WHERE leave_id = ?', [leave.id]);
      return rows[0];
    }

    const [result] = await pool.query(
      `INSERT INTO employee_leave_history (
        leave_id, employee_id, leave_type, start_date, end_date, days, status, approved_by, reason
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        leave.id,
        leave.employee_id,
        leave.leave_type,
        leave.start_date,
        leave.end_date,
        days,
        leave.status,
        approvedBy,
        leave.reason
      ]
    );
    const [rows] = await pool.query('SELECT * FROM employee_leave_history WHERE id = ?', [result.insertId]);
    return rows[0];
  }
}

module.exports = EmployeeLeaveHistory;
