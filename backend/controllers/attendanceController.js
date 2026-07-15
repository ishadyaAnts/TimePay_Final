const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const Branch = require('../models/Branch');
const formatAttendance = require('../utils/formatAttendance');
const moment = require('moment');

exports.clockIn = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const today = moment().startOf('day');
    const todayStr = today.format('YYYY-MM-DD');
    
    const existingAttendance = await Attendance.findByEmployeeAndDate(employee.id, todayStr);

    if (existingAttendance && existingAttendance.clock_in) {
      return res.status(400).json({ error: 'Already clocked in today' });
    }

    const clockInTime = new Date();
    const workType = req.body.workType || 'office';

    // Calculate if late (assuming 9 AM start time)
    const expectedStartTime = moment(today).hour(9).minute(0);
    const lateMinutes = moment(clockInTime).isAfter(expectedStartTime) 
      ? moment(clockInTime).diff(expectedStartTime, 'minutes') 
      : 0;

    let attendance;
    if (existingAttendance) {
      attendance = await Attendance.update(existingAttendance.id, {
        clock_in: clockInTime,
        status: 'present',
        work_type: workType,
        late_minutes: lateMinutes
      });
    } else {
      attendance = await Attendance.create({
        employee_id: employee.id,
        branch_id: employee.branch_id,
        date: todayStr,
        clock_in: clockInTime,
        status: 'present',
        work_type: workType,
        late_minutes: lateMinutes
      });
    }

    res.json({
      success: true,
      data: attendance,
      message: 'Clocked in successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.clockOut = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const today = moment().startOf('day');
    const todayStr = today.format('YYYY-MM-DD');
    
    const attendance = await Attendance.findByEmployeeAndDate(employee.id, todayStr);

    if (!attendance || !attendance.clock_in) {
      return res.status(400).json({ error: 'No clock in found for today' });
    }

    if (attendance.clock_out) {
      return res.status(400).json({ error: 'Already clocked out today' });
    }

    const clockOutTime = new Date();
    const breakTime = req.body.breakTime || 60;

    // Calculate early leave (assuming 6 PM end time)
    const expectedEndTime = moment(today).hour(18).minute(0);
    const earlyLeaveMinutes = moment(clockOutTime).isBefore(expectedEndTime) 
      ? expectedEndTime.diff(moment(clockOutTime), 'minutes') 
      : 0;

    // Calculate work hours
    const standardWorkHours = employee.working_hours_per_day || 8;
    const { regular_hours, overtime_hours } = Attendance.calculateWorkHours(
      attendance.clock_in,
      clockOutTime,
      breakTime,
      standardWorkHours
    );

    const updatedAttendance = await Attendance.update(attendance.id, {
      clock_out: clockOutTime,
      break_time: breakTime,
      early_leave_minutes: earlyLeaveMinutes,
      regular_hours,
      overtime_hours
    });

    res.json({
      success: true,
      data: updatedAttendance,
      message: 'Clocked out successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getMyAttendance = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const { startDate, endDate, month, year } = req.query;
    
    let filters = { employee_id: employee.id };
    
    if (startDate && endDate) {
      filters.start_date = startDate;
      filters.end_date = endDate;
    } else if (month && year) {
      const start = moment().year(year).month(month - 1).startOf('month');
      const end = moment().year(year).month(month - 1).endOf('month');
      filters.start_date = start.format('YYYY-MM-DD');
      filters.end_date = end.format('YYYY-MM-DD');
    }

    const attendance = await Attendance.findAll(filters);

    // Populate branch data
    for (const att of attendance) {
      if (att.branch_id) {
        att.branch = await Branch.findById(att.branch_id);
      }
    }

    // Calculate summary
    const summary = {
      totalDays: attendance.length,
      presentDays: attendance.filter(a => a.status === 'present').length,
      absentDays: attendance.filter(a => a.status === 'absent').length,
      leaveDays: attendance.filter(a => a.status === 'on-leave').length,
      totalRegularHours: attendance.reduce((sum, a) => sum + Number(a.regular_hours || 0), 0),
      totalOvertimeHours: attendance.reduce((sum, a) => sum + Number(a.overtime_hours || 0), 0),
      totalLateMinutes: attendance.reduce((sum, a) => sum + Number(a.late_minutes || 0), 0),
      totalEarlyLeaveMinutes: attendance.reduce((sum, a) => sum + Number(a.early_leave_minutes || 0), 0)
    };

    res.json({
      success: true,
      data: {
        attendance: attendance.map((row) => formatAttendance(row, employee)),
        summary
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getTodayAttendance = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const today = moment().startOf('day');
    const todayStr = today.format('YYYY-MM-DD');
    
    const attendance = await Attendance.findByEmployeeAndDate(employee.id, todayStr);

    if (attendance && attendance.branch_id) {
      attendance.branch = await Branch.findById(attendance.branch_id);
    }

    res.json({
      success: true,
      data: attendance
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getAllAttendance = async (req, res) => {
  try {
    const { startDate, endDate, employeeId, department, branchId, status } = req.query;
    
    let filters = {};
    
    if (startDate && endDate) {
      filters.start_date = startDate;
      filters.end_date = endDate;
    }
    
    if (employeeId) {
      filters.employee_id = employeeId;
    }

    if (branchId) {
      filters.branch_id = branchId;
    }

    if (status) {
      filters.status = status;
    }

    const attendance = await Attendance.findAll(filters);

    // Populate employee and branch data
    for (const att of attendance) {
      if (att.employee_id) {
        att.employee = await Employee.findById(att.employee_id);
      }
      if (att.branch_id) {
        att.branch = await Branch.findById(att.branch_id);
      }
    }

    let filteredAttendance = attendance;
    
    if (department) {
      filteredAttendance = attendance.filter(a => 
        a.employee?.department === department
      );
    }

    res.json({
      success: true,
      data: filteredAttendance.map((row) => formatAttendance(row, row.employee))
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getEmployeeAttendance = async (req, res) => {
  try {
    const { startDate, endDate, month, year } = req.query;
    
    let filters = { employee_id: req.params.employeeId };
    
    if (startDate && endDate) {
      filters.start_date = startDate;
      filters.end_date = endDate;
    } else if (month && year) {
      const start = moment().year(year).month(month - 1).startOf('month');
      const end = moment().year(year).month(month - 1).endOf('month');
      filters.start_date = start.format('YYYY-MM-DD');
      filters.end_date = end.format('YYYY-MM-DD');
    }

    const attendance = await Attendance.findAll(filters);

    // Populate employee and branch data
    for (const att of attendance) {
      if (att.employee_id) {
        att.employee = await Employee.findById(att.employee_id);
      }
      if (att.branch_id) {
        att.branch = await Branch.findById(att.branch_id);
      }
    }

    res.json({
      success: true,
      data: attendance
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.markAttendance = async (req, res) => {
  try {
    const { employeeId, date, status, clockIn, clockOut, notes, breakTime } = req.body;

    const employee = await Employee.findById(employeeId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const attendanceDate = moment(date).startOf('day').format('YYYY-MM-DD');
    
    const existingAttendance = await Attendance.findByEmployeeAndDate(employeeId, attendanceDate);

    const standardWorkHours = employee.working_hours_per_day || 8;
    let regularHours = 0;
    let overtimeHours = 0;

    if (clockIn && clockOut) {
      const calculated = Attendance.calculateWorkHours(
        new Date(clockIn),
        new Date(clockOut),
        breakTime || 60,
        standardWorkHours
      );
      regularHours = calculated.regular_hours;
      overtimeHours = calculated.overtime_hours;
    }

    if (existingAttendance) {
      const updated = await Attendance.update(existingAttendance.id, {
        status,
        clock_in: clockIn ? new Date(clockIn) : null,
        clock_out: clockOut ? new Date(clockOut) : null,
        break_time: breakTime || 60,
        notes,
        approved_by: req.user.userId,
        regular_hours: regularHours,
        overtime_hours: overtimeHours
      });
      return res.json({
        success: true,
        data: formatAttendance(updated, employee),
        message: 'Attendance updated successfully'
      });
    }

    const attendance = await Attendance.create({
      employee_id: employeeId,
      branch_id: employee.branch_id,
      date: attendanceDate,
      status,
      clock_in: clockIn ? new Date(clockIn) : null,
      clock_out: clockOut ? new Date(clockOut) : null,
      break_time: breakTime || 60,
      notes,
      approved_by: req.user.userId,
      regular_hours: regularHours,
      overtime_hours: overtimeHours
    });

    res.status(201).json({
      success: true,
      data: formatAttendance(attendance, employee),
      message: 'Attendance marked successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.updateAttendance = async (req, res) => {
  try {
    const attendance = await Attendance.findById(req.params.id);
    
    if (!attendance) {
      return res.status(404).json({ error: 'Attendance record not found' });
    }

    const updateData = { ...req.body, approved_by: req.user.userId };

    // Recalculate work hours if clock times are updated
    if (req.body.clock_in && req.body.clock_out) {
      const employee = await Employee.findById(attendance.employee_id);
      const standardWorkHours = employee.working_hours_per_day || 8;
      const calculated = Attendance.calculateWorkHours(
        new Date(req.body.clock_in),
        new Date(req.body.clock_out),
        req.body.break_time || attendance.break_time || 60,
        standardWorkHours
      );
      updateData.regular_hours = calculated.regular_hours;
      updateData.overtime_hours = calculated.overtime_hours;
    }

    const updatedAttendance = await Attendance.update(req.params.id, updateData);

    res.json({
      success: true,
      data: updatedAttendance,
      message: 'Attendance updated successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getAttendanceReport = async (req, res) => {
  try {
    const { month, year, branchId, department } = req.query;
    
    const startDate = moment().year(year).month(month - 1).startOf('month');
    const endDate = moment().year(year).month(month - 1).endOf('month');

    let filters = {
      start_date: startDate.format('YYYY-MM-DD'),
      end_date: endDate.format('YYYY-MM-DD')
    };

    if (branchId) {
      filters.branch_id = branchId;
    }

    const attendance = await Attendance.findAll(filters);

    // Populate employee and branch data
    for (const att of attendance) {
      if (att.employee_id) {
        att.employee = await Employee.findById(att.employee_id);
      }
      if (att.branch_id) {
        att.branch = await Branch.findById(att.branch_id);
      }
    }

    let filteredAttendance = attendance;
    
    if (department) {
      filteredAttendance = attendance.filter(a => 
        a.employee?.department === department
      );
    }

    const report = {};
    
    filteredAttendance.forEach(record => {
      const employeeId = record.employee_id;
      
      if (!report[employeeId]) {
        report[employeeId] = {
          employee: record.employee,
          branch: record.branch,
          present: 0,
          absent: 0,
          'half-day': 0,
          'on-leave': 0,
          holiday: 0,
          weekend: 0,
          totalRegularHours: 0,
          totalOvertimeHours: 0,
          totalLateMinutes: 0,
          totalEarlyLeaveMinutes: 0,
          workingDays: 0
        };
      }
      
      if (record.status) {
        report[employeeId][record.status]++;
      }
      
      if (record.status === 'present') {
        report[employeeId].workingDays++;
      }
      
      report[employeeId].totalRegularHours += record.regular_hours || 0;
      report[employeeId].totalOvertimeHours += record.overtime_hours || 0;
      report[employeeId].totalLateMinutes += record.late_minutes || 0;
      report[employeeId].totalEarlyLeaveMinutes += record.early_leave_minutes || 0;
    });

    res.json({
      success: true,
      data: Object.values(report)
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getBranchAttendanceStats = async (req, res) => {
  try {
    const { branchId } = req.params;
    const { date } = req.query;
    
    const targetDate = date ? moment(date).startOf('day') : moment().startOf('day');
    const targetDateStr = targetDate.format('YYYY-MM-DD');
    
    const attendance = await Attendance.findAll({
      branch_id: branchId,
      date: targetDateStr
    });

    // Populate employee data
    for (const att of attendance) {
      if (att.employee_id) {
        att.employee = await Employee.findById(att.employee_id);
      }
    }

    const stats = {
      totalEmployees: attendance.length,
      present: attendance.filter(a => a.status === 'present').length,
      absent: attendance.filter(a => a.status === 'absent').length,
      onLeave: attendance.filter(a => a.status === 'on-leave').length,
      late: attendance.filter(a => a.late_minutes > 0).length,
      overtime: attendance.filter(a => a.overtime_hours > 0).length,
      avgRegularHours: attendance.length > 0 ? attendance.reduce((sum, a) => sum + (a.regular_hours || 0), 0) / attendance.length : 0,
      totalOvertimeHours: attendance.reduce((sum, a) => sum + (a.overtime_hours || 0), 0)
    };

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getAttendanceStats = async (req, res) => {
  try {
    const { month, year, branchId } = req.query;
    
    let filters = {};
    
    if (month && year) {
      const startDate = moment().year(year).month(month - 1).startOf('month');
      const endDate = moment().year(year).month(month - 1).endOf('month');
      filters.start_date = startDate.format('YYYY-MM-DD');
      filters.end_date = endDate.format('YYYY-MM-DD');
    }
    
    if (branchId) {
      filters.branch_id = branchId;
    }

    const attendance = await Attendance.findAll(filters);

    const stats = {
      totalRecords: attendance.length,
      presentCount: attendance.filter(a => a.status === 'present').length,
      absentCount: attendance.filter(a => a.status === 'absent').length,
      leaveCount: attendance.filter(a => a.status === 'on-leave').length,
      totalRegularHours: attendance.reduce((sum, a) => sum + (a.regular_hours || 0), 0),
      totalOvertimeHours: attendance.reduce((sum, a) => sum + (a.overtime_hours || 0), 0),
      totalLateMinutes: attendance.reduce((sum, a) => sum + (a.late_minutes || 0), 0),
      avgRegularHours: attendance.length > 0 ? attendance.reduce((sum, a) => sum + (a.regular_hours || 0), 0) / attendance.length : 0,
      avgOvertimeHours: attendance.length > 0 ? attendance.reduce((sum, a) => sum + (a.overtime_hours || 0), 0) / attendance.length : 0
    };

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};