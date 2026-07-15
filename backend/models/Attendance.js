const pool = require('../config/database');

class Attendance {
  static async create(attendanceData) {
    const {
      employee_id, branch_id, date, clock_in, clock_out, break_time,
      regular_hours, overtime_hours, late_minutes, early_leave_minutes,
      status, work_type, notes, approved_by
    } = attendanceData;

    const [result] = await pool.query(
      `INSERT INTO attendance (
        employee_id, branch_id, date, clock_in, clock_out, break_time,
        regular_hours, overtime_hours, late_minutes, early_leave_minutes,
        status, work_type, notes, approved_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employee_id, branch_id, date, clock_in, clock_out, break_time || 0,
        regular_hours || 0, overtime_hours || 0, late_minutes || 0, early_leave_minutes || 0,
        status || 'present', work_type || 'office', notes, approved_by
      ]
    );

    return this.findById(result.insertId);
  }

  static async findById(id) {
    const [rows] = await pool.query('SELECT * FROM attendance WHERE id = ?', [id]);
    const attendance = rows[0] || null;
    if (attendance) {
      attendance.totalHours = this.calculateTotalHours(attendance);
    }
    return attendance;
  }

  static async findByEmployeeAndDate(employeeId, date) {
    const [rows] = await pool.query(
      'SELECT * FROM attendance WHERE employee_id = ? AND date = ?',
      [employeeId, date]
    );
    const attendance = rows[0] || null;
    if (attendance) {
      attendance.totalHours = this.calculateTotalHours(attendance);
    }
    return attendance;
  }

  static async findAll(filters = {}) {
    let query = 'SELECT * FROM attendance WHERE 1=1';
    const params = [];

    if (filters.employee_id) {
      query += ' AND employee_id = ?';
      params.push(filters.employee_id);
    }

    if (filters.branch_id) {
      query += ' AND branch_id = ?';
      params.push(filters.branch_id);
    }

    if (filters.date) {
      query += ' AND date = ?';
      params.push(filters.date);
    }

    if (filters.start_date && filters.end_date) {
      query += ' AND date BETWEEN ? AND ?';
      params.push(filters.start_date, filters.end_date);
    }

    if (filters.status) {
      query += ' AND status = ?';
      params.push(filters.status);
    }

    if (filters.work_type) {
      query += ' AND work_type = ?';
      params.push(filters.work_type);
    }

    query += ' ORDER BY date DESC, clock_in ASC';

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
      row.totalHours = this.calculateTotalHours(row);
      return row;
    });
  }

  static async update(id, updateData) {
    const updates = [];
    const params = [];

    if (updateData.clock_in !== undefined) {
      updates.push('clock_in = ?');
      params.push(updateData.clock_in);
    }

    if (updateData.clock_out !== undefined) {
      updates.push('clock_out = ?');
      params.push(updateData.clock_out);
    }

    if (updateData.break_time !== undefined) {
      updates.push('break_time = ?');
      params.push(updateData.break_time);
    }

    if (updateData.regular_hours !== undefined) {
      updates.push('regular_hours = ?');
      params.push(updateData.regular_hours);
    }

    if (updateData.overtime_hours !== undefined) {
      updates.push('overtime_hours = ?');
      params.push(updateData.overtime_hours);
    }

    if (updateData.late_minutes !== undefined) {
      updates.push('late_minutes = ?');
      params.push(updateData.late_minutes);
    }

    if (updateData.early_leave_minutes !== undefined) {
      updates.push('early_leave_minutes = ?');
      params.push(updateData.early_leave_minutes);
    }

    if (updateData.status) {
      updates.push('status = ?');
      params.push(updateData.status);
    }

    if (updateData.work_type) {
      updates.push('work_type = ?');
      params.push(updateData.work_type);
    }

    if (updateData.notes !== undefined) {
      updates.push('notes = ?');
      params.push(updateData.notes);
    }

    if (updateData.approved_by !== undefined) {
      updates.push('approved_by = ?');
      params.push(updateData.approved_by);
    }

    if (updates.length === 0) return null;

    params.push(id);
    await pool.query(`UPDATE attendance SET ${updates.join(', ')} WHERE id = ?`, params);

    return this.findById(id);
  }

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM attendance WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async clockIn(employeeId, branchId, date, clockInTime) {
    const existing = await this.findByEmployeeAndDate(employeeId, date);
    if (existing) {
      return this.update(existing.id, { clock_in: clockInTime });
    }
    return this.create({
      employee_id: employeeId,
      branch_id: branchId,
      date: date,
      clock_in: clockInTime
    });
  }

  static async clockOut(employeeId, date, clockOutTime) {
    const existing = await this.findByEmployeeAndDate(employeeId, date);
    if (!existing) return null;

    const attendance = await this.update(existing.id, { clock_out: clockOutTime });
    if (attendance) {
      const workHours = this.calculateWorkHours(attendance);
      await this.update(existing.id, {
        regular_hours: workHours.regularHours,
        overtime_hours: workHours.overtimeHours
      });
    }
    return attendance;
  }

  static calculateTotalHours(attendance) {
    if (attendance.clock_in && attendance.clock_out) {
      const diff = new Date(attendance.clock_out) - new Date(attendance.clock_in);
      const hours = diff / (1000 * 60 * 60) - (attendance.break_time / 60);
      return Math.round(hours * 100) / 100;
    }
    return 0;
  }

  static calculateWorkHours(attendance, standardWorkHours = 8) {
    const totalHours = this.calculateTotalHours(attendance);

    if (totalHours <= standardWorkHours) {
      return {
        regularHours: totalHours,
        overtimeHours: 0,
        totalHours: totalHours
      };
    } else {
      return {
        regularHours: standardWorkHours,
        overtimeHours: totalHours - standardWorkHours,
        totalHours: totalHours
      };
    }
  }

  static async getEmployeeAttendanceInRange(employeeId, startDate, endDate) {
    return this.findAll({
      employee_id: employeeId,
      start_date: startDate,
      end_date: endDate
    });
  }

  static async getBranchAttendanceInRange(branchId, startDate, endDate) {
    return this.findAll({
      branch_id: branchId,
      start_date: startDate,
      end_date: endDate
    });
  }
}

module.exports = Attendance;