const moment = require('moment');
const Attendance = require('../models/Attendance');
const EmployeeLeaveHistory = require('../models/EmployeeLeaveHistory');

const syncLeaveHistory = async (leave, approvedBy = null) => {
  if (!leave) return;
  await EmployeeLeaveHistory.upsertFromLeave(leave, approvedBy);
};

const markAttendanceForApprovedLeave = async (leave, employee) => {
  if (!leave || !employee) return;

  const start = moment(leave.start_date).startOf('day');
  const end = moment(leave.end_date).startOf('day');
  const current = start.clone();

  while (current.isSameOrBefore(end, 'day')) {
    if (current.day() !== 0 && current.day() !== 6) {
      const dateStr = current.format('YYYY-MM-DD');
      const note = `Approved leave #${leave.id} (${leave.leave_type})`;
      const existing = await Attendance.findByEmployeeAndDate(leave.employee_id, dateStr);

      if (existing) {
        await Attendance.update(existing.id, { status: 'on-leave', notes: note });
      } else {
        await Attendance.create({
          employee_id: leave.employee_id,
          branch_id: employee.branch_id,
          date: dateStr,
          status: 'on-leave',
          notes: note,
          work_type: 'office'
        });
      }
    }
    current.add(1, 'day');
  }
};

module.exports = { syncLeaveHistory, markAttendanceForApprovedLeave };
