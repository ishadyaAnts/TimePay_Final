const Leave = require('../models/Leave');
const LeaveDocument = require('../models/LeaveDocument');
const Employee = require('../models/Employee');
const User = require('../models/User');
const Notification = require('../models/Notification');
const formatLeave = require('../utils/formatLeave');
const { syncLeaveHistory, markAttendanceForApprovedLeave } = require('../utils/leaveHelpers');
const moment = require('moment');

const MANAGER_ROLES = ['admin', 'hr_manager', 'branch_manager'];
const BALANCE_FIELDS = {
  annual: 'leave_balance_annual',
  sick: 'leave_balance_sick',
  casual: 'leave_balance_casual',
  personal: 'leave_balance_personal',
  maternity: 'leave_balance_maternity',
  paternity: 'leave_balance_paternity',
  unpaid: 'leave_balance_unpaid'
};

const getLeaveDays = (leave) => (leave.is_half_day ? 0.5 : Leave.calculateBusinessDays(leave));

const parseLeaveFilters = (query) => {
  const filters = {};
  if (query.status) filters.status = query.status;
  if (query.leaveType) filters.leave_type = query.leaveType;
  if (query.startDate && query.endDate) {
    filters.start_date = query.startDate;
    filters.end_date = query.endDate;
  }
  return filters;
};

const formatLeaves = async (leaves, employeeMap = {}) => {
  const formatted = [];
  for (const leave of leaves) {
    if (!leave.employee && employeeMap[leave.employee_id]) {
      leave.employee = employeeMap[leave.employee_id];
    }
    formatted.push(await formatLeave(leave));
  }
  return formatted;
};

const validateLeaveRequest = async (employee, leaveType, startDate, endDate, reason) => {
  if (!employee) return 'Employee not found';
  if (!leaveType || !startDate || !endDate || !reason?.trim()) {
    return 'Leave type, dates, and reason are required';
  }

  const start = moment(startDate);
  const end = moment(endDate);
  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return 'Invalid date range';
  }

  const existing = await Leave.findAll({ employee_id: employee.id, status: 'pending' });
  const approved = await Leave.findAll({ employee_id: employee.id, status: 'approved' });
  const overlaps = [...existing, ...approved].some((leave) => {
    const leaveStart = moment(leave.start_date);
    const leaveEnd = moment(leave.end_date);
    return !start.isAfter(leaveEnd, 'day') && !end.isBefore(leaveStart, 'day');
  });
  if (overlaps) return 'Employee already has a leave request for overlapping dates';

  const balanceField = BALANCE_FIELDS[leaveType];
  if (balanceField && leaveType !== 'unpaid') {
    const days = getLeaveDays({ start_date: startDate, end_date: endDate, is_half_day: false });
    const balance = Number(employee[balanceField] || 0);
    if (days > balance) {
      return `Insufficient ${leaveType} leave balance (${balance} days remaining)`;
    }
  }

  return null;
};

const checkApprovalPermission = async (leave, user) => {
  if (!MANAGER_ROLES.includes(user.role)) {
    return 'You are not allowed to process leave requests';
  }
  if (leave.created_by) {
    const creator = await User.findById(leave.created_by);
    if (creator?.role === 'hr_manager' && user.role !== 'admin') {
      return 'Only admin can approve leave requests created by HR';
    }
  }
  if (user.role === 'branch_manager') {
    const managerEmployee = (await Employee.findAll({ user_id: user.userId }))[0];
    const requestEmployee = await Employee.findById(leave.employee_id);
    if (managerEmployee && requestEmployee && managerEmployee.branch_id !== requestEmployee.branch_id) {
      return 'You can only process leave requests for your branch';
    }
  }
  return null;
};

const notifyEmployee = async (employeeId, type, title, message, leaveId) => {
  await Notification.create({
    recipient_id: employeeId,
    type,
    title,
    message,
    related_model: 'Leave',
    related_id: leaveId
  });
};

const notifyAdmins = async (title, message, leaveId) => {
  const admins = await User.findAll({ role: 'admin', is_active: true });
  for (const admin of admins) {
    const adminEmployee = (await Employee.findAll({ user_id: admin.id }))[0];
    if (adminEmployee) {
      await Notification.create({
        recipient_id: adminEmployee.id,
        type: 'leave_request',
        title,
        message,
        related_model: 'Leave',
        related_id: leaveId
      });
    }
  }
};

const deductLeaveBalance = async (employeeId, leaveType, days) => {
  const field = BALANCE_FIELDS[leaveType];
  if (!field || leaveType === 'unpaid') return;
  const employee = await Employee.findById(employeeId);
  if (!employee) return;
  const current = Number(employee[field] || 0);
  await Employee.update(employeeId, { [field]: Math.max(0, current - days) });
};

exports.applyOnBehalf = async (req, res) => {
  try {
    const employeeId = parseInt(req.body.employeeId, 10);
    const { leaveType, startDate, endDate, reason } = req.body;

    if (!employeeId) {
      return res.status(400).json({ error: 'Employee is required' });
    }

    const employee = await Employee.findById(employeeId);

    const validationError = await validateLeaveRequest(employee, leaveType, startDate, endDate, reason);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    if (leaveType === 'sick' && !req.file) {
      return res.status(400).json({ error: 'Medical document is required for sick leave' });
    }

    if (req.user.role === 'branch_manager') {
      const managerEmployee = (await Employee.findAll({ user_id: req.user.userId }))[0];
      if (managerEmployee && employee.branch_id !== managerEmployee.branch_id) {
        return res.status(403).json({ error: 'You can only create leave for employees in your branch' });
      }
    }

    const leave = await Leave.create({
      employee_id: employee.id,
      leave_type: leaveType,
      start_date: moment(startDate).format('YYYY-MM-DD'),
      end_date: moment(endDate).format('YYYY-MM-DD'),
      reason: reason.trim(),
      status: 'pending',
      created_by: req.user.userId
    });

    if (req.file) {
      await LeaveDocument.create({
        leave_id: leave.id,
        name: req.file.originalname,
        url: `/uploads/leaves/${req.file.filename}`
      });
    }

    await syncLeaveHistory(leave);

    const message = `Leave request for ${employee.first_name} ${employee.last_name} (${leaveType}) is pending approval`;
    if (req.user.role === 'hr_manager') {
      await notifyAdmins('New Leave Request (HR Entry)', message, leave.id);
    } else {
      const hrUsers = await User.findAll({ role: 'hr_manager', is_active: true });
      for (const hr of hrUsers) {
        const hrEmployee = (await Employee.findAll({ user_id: hr.id }))[0];
        if (hrEmployee) {
          await Notification.create({
            recipient_id: hrEmployee.id,
            type: 'leave_request',
            title: 'New Leave Request',
            message,
            related_model: 'Leave',
            related_id: leave.id
          });
        }
      }
    }

    res.status(201).json({
      success: true,
      data: await formatLeave(leave),
      message: 'Leave request created and pending approval'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getMyLeaves = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];
    if (!employee) {
      return res.json({ success: true, data: [] });
    }

    const leaves = await Leave.findAll({ employee_id: employee.id, ...parseLeaveFilters(req.query) });
    res.json({ success: true, data: await formatLeaves(leaves) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getAllLeaves = async (req, res) => {
  try {
    const leaves = await Leave.findAll(parseLeaveFilters(req.query));
    const employeeMap = {};
    for (const leave of leaves) {
      if (leave.employee_id && !employeeMap[leave.employee_id]) {
        employeeMap[leave.employee_id] = await Employee.findById(leave.employee_id);
      }
    }

    let filtered = leaves;
    if (req.user.role === 'branch_manager') {
      const managerEmployee = (await Employee.findAll({ user_id: req.user.userId }))[0];
      if (managerEmployee) {
        filtered = leaves.filter((l) => employeeMap[l.employee_id]?.branch_id === managerEmployee.branch_id);
      }
    }

    res.json({ success: true, data: await formatLeaves(filtered, employeeMap) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getPendingLeaves = async (req, res) => {
  try {
    const leaves = await Leave.findAll({ status: 'pending' });
    const employeeMap = {};
    for (const leave of leaves) {
      if (leave.employee_id && !employeeMap[leave.employee_id]) {
        employeeMap[leave.employee_id] = await Employee.findById(leave.employee_id);
      }
    }

    let filtered = leaves;
    if (req.user.role === 'branch_manager') {
      const managerEmployee = (await Employee.findAll({ user_id: req.user.userId }))[0];
      if (managerEmployee) {
        filtered = leaves.filter((l) => employeeMap[l.employee_id]?.branch_id === managerEmployee.branch_id);
      }
    }

    if (req.user.role !== 'admin') {
      const withoutHrEntries = [];
      for (const leave of filtered) {
        if (leave.created_by) {
          const creator = await User.findById(leave.created_by);
          if (creator?.role === 'hr_manager') continue;
        }
        withoutHrEntries.push(leave);
      }
      filtered = withoutHrEntries;
    }

    res.json({ success: true, data: await formatLeaves(filtered, employeeMap) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.approveLeave = async (req, res) => {
  try {
    const leave = await Leave.findById(req.params.id);
    if (!leave) return res.status(404).json({ error: 'Leave request not found' });
    if (leave.status !== 'pending') return res.status(400).json({ error: 'Leave request already processed' });

    const permissionError = await checkApprovalPermission(leave, req.user);
    if (permissionError) return res.status(403).json({ error: permissionError });

    const days = getLeaveDays(leave);
    await Leave.approve(req.params.id, req.user.userId, req.body.comments || '');
    await deductLeaveBalance(leave.employee_id, leave.leave_type, days);

    const approvedLeave = await Leave.findById(req.params.id);
    const employee = await Employee.findById(leave.employee_id);

    await syncLeaveHistory(approvedLeave, req.user.userId);
    if (employee) {
      await markAttendanceForApprovedLeave(approvedLeave, employee);
    }

    if (employee) {
      await notifyEmployee(
        employee.id,
        'leave_approved',
        'Leave Request Approved',
        `Your ${leave.leave_type} leave from ${moment(leave.start_date).format('DD/MM/YYYY')} to ${moment(leave.end_date).format('DD/MM/YYYY')} has been approved`,
        leave.id
      );
    }

    res.json({
      success: true,
      data: await formatLeave(await Leave.findById(req.params.id)),
      message: 'Leave approved successfully'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.rejectLeave = async (req, res) => {
  try {
    const reason = req.body.reason?.trim();
    if (!reason) return res.status(400).json({ error: 'Rejection reason is required' });

    const leave = await Leave.findById(req.params.id);
    if (!leave) return res.status(404).json({ error: 'Leave request not found' });
    if (leave.status !== 'pending') return res.status(400).json({ error: 'Leave request already processed' });

    const permissionError = await checkApprovalPermission(leave, req.user);
    if (permissionError) return res.status(403).json({ error: permissionError });

    await Leave.reject(req.params.id, req.user.userId, reason);

    const rejectedLeave = await Leave.findById(req.params.id);
    await syncLeaveHistory(rejectedLeave, req.user.userId);

    const employee = await Employee.findById(leave.employee_id);
    if (employee) {
      await notifyEmployee(
        employee.id,
        'leave_rejected',
        'Leave Request Rejected',
        `Your ${leave.leave_type} leave request was rejected. Reason: ${reason}`,
        leave.id
      );
    }

    res.json({
      success: true,
      data: await formatLeave(await Leave.findById(req.params.id)),
      message: 'Leave rejected successfully'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// Keep config/stats endpoints - simplified stubs for unused apply/cancel
exports.applyLeave = async (req, res) => {
  res.status(403).json({ error: 'Employees cannot apply for leave directly. Please contact HR or your manager.' });
};

exports.getLeaveBalance = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];
    if (!employee) return res.json({ success: true, data: {} });

    res.json({
      success: true,
      data: {
        annual: employee.leave_balance_annual,
        sick: employee.leave_balance_sick,
        casual: employee.leave_balance_casual,
        personal: employee.leave_balance_personal
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.cancelLeave = async (req, res) => {
  res.status(403).json({ error: 'Please contact HR to cancel a leave request' });
};

exports.getEmployeeLeaves = async (req, res) => {
  try {
    const leaves = await Leave.findAll({
      employee_id: req.params.employeeId,
      ...parseLeaveFilters(req.query)
    });
    res.json({ success: true, data: await formatLeaves(leaves) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const LeaveConfiguration = require('../models/LeaveConfiguration');

exports.getLeaveConfigurations = async (req, res) => {
  try {
    const configurations = await LeaveConfiguration.getActiveConfigurations();
    res.json({ success: true, data: configurations });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.createLeaveConfiguration = async (req, res) => {
  try {
    const configuration = await LeaveConfiguration.create(req.body);
    res.status(201).json({ success: true, data: configuration });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateLeaveConfiguration = async (req, res) => {
  try {
    const configuration = await LeaveConfiguration.update(req.params.id, req.body);
    if (!configuration) return res.status(404).json({ error: 'Leave configuration not found' });
    res.json({ success: true, data: configuration });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getLeaveStats = async (req, res) => {
  try {
    const leaves = await Leave.findAll();
    res.json({
      success: true,
      data: {
        totalRequests: leaves.length,
        pending: leaves.filter((l) => l.status === 'pending').length,
        approved: leaves.filter((l) => l.status === 'approved').length,
        rejected: leaves.filter((l) => l.status === 'rejected').length
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
