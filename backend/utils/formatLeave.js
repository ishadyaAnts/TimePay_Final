const Leave = require('../models/Leave');
const LeaveDocument = require('../models/LeaveDocument');
const Employee = require('../models/Employee');
const User = require('../models/User');
const formatEmployee = require('./formatEmployee');

const formatLeave = async (leaveRow) => {
  if (!leaveRow) return null;

  let employee = null;
  if (leaveRow.employee_id) {
    const employeeRow = leaveRow.employee
      ? leaveRow.employee
      : await Employee.findById(leaveRow.employee_id);
    employee = formatEmployee(employeeRow);
  }

  let createdBy = null;
  if (leaveRow.created_by) {
    const creator = await User.findById(leaveRow.created_by);
    if (creator) {
      createdBy = { id: creator.id, email: creator.email, role: creator.role };
    }
  }

  let approvedBy = null;
  if (leaveRow.approved_by) {
    const approver = await User.findById(leaveRow.approved_by);
    if (approver) approvedBy = { id: approver.id, email: approver.email, role: approver.role };
  }

  let rejectedBy = null;
  if (leaveRow.rejected_by) {
    const rejecter = await User.findById(leaveRow.rejected_by);
    if (rejecter) rejectedBy = { id: rejecter.id, email: rejecter.email, role: rejecter.role };
  }

  const numberOfDays = leaveRow.numberOfDays
    ?? (leaveRow.is_half_day ? 0.5 : Leave.calculateBusinessDays(leaveRow));

  const documents = await LeaveDocument.findByLeaveId(leaveRow.id);

  return {
    id: leaveRow.id,
    employeeId: leaveRow.employee_id,
    employee,
    leaveType: leaveRow.leave_type,
    startDate: leaveRow.start_date,
    endDate: leaveRow.end_date,
    reason: leaveRow.reason,
    status: leaveRow.status,
    numberOfDays: numberOfDays ?? leaveRow.businessDays,
    businessDays: leaveRow.businessDays,
    isHalfDay: Boolean(leaveRow.is_half_day),
    priority: leaveRow.priority,
    approvalComments: leaveRow.approval_comments,
    rejectionReason: leaveRow.rejection_reason,
    createdBy,
    approvedBy,
    rejectedBy,
    approvalDate: leaveRow.approval_date,
    rejectionDate: leaveRow.rejection_date,
    createdAt: leaveRow.created_at,
    requiresAdminApproval: createdBy?.role === 'hr_manager',
    documents: documents.map((doc) => ({
      id: doc.id,
      name: doc.name,
      url: doc.url
    }))
  };
};

module.exports = formatLeave;
