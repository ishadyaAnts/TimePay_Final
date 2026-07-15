const Payroll = require('../models/Payroll');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const Notification = require('../models/Notification');
const Branch = require('../models/Branch');
const PDFDocument = require('pdfkit');
const moment = require('moment');
const { buildPayrollData } = require('../utils/payrollCalculator');
const { formatPayroll, formatPayrolls } = require('../utils/formatPayroll');

const getMonthRange = (month, year) => ({
  startDate: `${year}-${String(month).padStart(2, '0')}-01`,
  endDate: moment(`${year}-${String(month).padStart(2, '0')}`, 'YYYY-MM').endOf('month').format('YYYY-MM-DD')
});

const createPayrollForEmployee = async (employee, month, year, bonus, generatedBy) => {
  const existing = await Payroll.findAll({ employee_id: employee.id, month, year });
  if (existing.length > 0) {
    return { status: 'already_exists', employeeId: employee.employee_id };
  }

  const { startDate, endDate } = getMonthRange(month, year);
  const attendance = await Attendance.findAll({
    employee_id: employee.id,
    start_date: startDate,
    end_date: endDate
  });

  const payrollData = buildPayrollData(employee, attendance, month, year, bonus);
  const unmarkedDays = payrollData.unmarked_days || 0;
  delete payrollData.unmarked_days;
  payrollData.generated_by = generatedBy;

  const payroll = await Payroll.create(payrollData);

  if (employee.id) {
    await Notification.create({
      recipient_id: employee.id,
      type: 'payslip',
      title: 'Payslip Generated',
      message: `Your payslip for ${moment().month(month - 1).format('MMMM')} ${year} has been generated`,
      related_model: 'Payroll',
      related_id: payroll.id
    });
  }

  return { status: 'success', employeeId: employee.employee_id, payroll, unmarkedDays };
};

exports.generatePayroll = async (req, res) => {
  try {
    const { employeeId, month, year, bonus = 0 } = req.body;

    const employee = await Employee.findById(employeeId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const result = await createPayrollForEmployee(employee, month, year, bonus, req.user.userId);

    if (result.status === 'already_exists') {
      return res.status(400).json({ error: 'Payroll already exists for this period' });
    }

    const warning = result.unmarkedDays > 0
      ? `${result.unmarkedDays} weekday(s) had no attendance record and were treated as absent`
      : null;

    res.status(201).json({
      success: true,
      data: formatPayroll(result.payroll, employee),
      warning,
      message: 'Payroll generated successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.bulkGeneratePayroll = async (req, res) => {
  try {
    const { month, year, branchId } = req.body;

    let filters = { status: 'active' };
    if (branchId) filters.branch_id = branchId;

    const employees = await Employee.findAll(filters);
    const results = [];

    const warnings = [];

    for (const employee of employees) {
      try {
        const result = await createPayrollForEmployee(employee, month, year, 0, req.user.userId);
        results.push({ employee: employee.employee_id, status: result.status });
        if (result.status === 'success' && result.unmarkedDays > 0) {
          warnings.push({
            employeeId: employee.employee_id,
            name: `${employee.first_name || ''} ${employee.last_name || ''}`.trim(),
            unmarkedDays: result.unmarkedDays
          });
        }
      } catch (err) {
        results.push({ employee: employee.employee_id, status: 'error', error: err.message });
      }
    }

    res.json({
      success: true,
      data: { results, warnings },
      message: 'Bulk payroll generation completed'
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.getMyPayslips = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];
    if (!employee) {
      return res.json({ success: true, data: [] });
    }

    const payrolls = await Payroll.findAll({ employee_id: employee.id });
    payrolls.sort((a, b) => b.year - a.year || b.month - a.month);

    res.json({
      success: true,
      data: await formatPayrolls(payrolls, { [employee.id]: employee })
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.getPayslip = async (req, res) => {
  try {
    const payroll = await Payroll.findById(req.params.id);
    if (!payroll) {
      return res.status(404).json({ error: 'Payslip not found' });
    }

    const employee = payroll.employee_id ? await Employee.findById(payroll.employee_id) : null;

    const employees = await Employee.findAll({ user_id: req.user.userId });
    const currentEmployee = employees[0];

    if (req.user.role === 'employee' && payroll.employee_id !== currentEmployee?.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json({
      success: true,
      data: formatPayroll(payroll, employee)
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.getAllPayrolls = async (req, res) => {
  try {
    const { month, year, department, status, branchId } = req.query;

    let filters = {};
    if (month) filters.month = parseInt(month, 10);
    if (year) filters.year = parseInt(year, 10);
    if (status) filters.payment_status = status;
    if (branchId) filters.branch_id = branchId;

    const payrolls = await Payroll.findAll(filters);
    const employeeMap = {};

    for (const payroll of payrolls) {
      if (payroll.employee_id && !employeeMap[payroll.employee_id]) {
        employeeMap[payroll.employee_id] = await Employee.findById(payroll.employee_id);
      }
    }

    let filteredPayrolls = payrolls;
    if (department) {
      filteredPayrolls = payrolls.filter((p) => employeeMap[p.employee_id]?.department === department);
    }

    filteredPayrolls.sort((a, b) => b.year - a.year || b.month - a.month);

    res.json({
      success: true,
      data: await formatPayrolls(filteredPayrolls, employeeMap)
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.updatePayroll = async (req, res) => {
  try {
    const payroll = await Payroll.update(req.params.id, req.body);
    if (!payroll) {
      return res.status(404).json({ error: 'Payroll not found' });
    }
    const employee = await Employee.findById(payroll.employee_id);
    res.json({
      success: true,
      data: formatPayroll(payroll, employee),
      message: 'Payroll updated successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.approvePayroll = async (req, res) => {
  try {
    const payroll = await Payroll.findById(req.params.id);
    if (!payroll) {
      return res.status(404).json({ error: 'Payroll not found' });
    }

    const updatedPayroll = await Payroll.update(req.params.id, {
      payment_status: 'approved',
      approved_by: req.user.userId,
      payment_method: req.body.paymentMethod || 'bank_transfer'
    });

    const employee = await Employee.findById(updatedPayroll.employee_id);
    res.json({
      success: true,
      data: formatPayroll(updatedPayroll, employee),
      message: 'Payroll approved successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.payPayroll = async (req, res) => {
  try {
    const payroll = await Payroll.findById(req.params.id);
    if (!payroll) {
      return res.status(404).json({ error: 'Payroll not found' });
    }

    if (payroll.payment_status !== 'approved') {
      return res.status(400).json({ error: 'Payroll must be approved before payment' });
    }

    const updatedPayroll = await Payroll.update(req.params.id, {
      payment_status: 'paid',
      payment_date: new Date(),
      payment_reference: req.body.paymentReference
    });

    const employee = await Employee.findById(updatedPayroll.employee_id);
    res.json({
      success: true,
      data: formatPayroll(updatedPayroll, employee),
      message: 'Payment recorded successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.getEmployeePayrolls = async (req, res) => {
  try {
    const payrolls = await Payroll.findAll({ employee_id: req.params.employeeId });
    const employee = await Employee.findById(req.params.employeeId);
    payrolls.sort((a, b) => b.year - a.year || b.month - a.month);

    res.json({
      success: true,
      data: await formatPayrolls(payrolls, { [employee?.id]: employee })
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.downloadPayslip = async (req, res) => {
  try {
    const payroll = await Payroll.findById(req.params.id);
    if (!payroll) {
      return res.status(404).json({ error: 'Payslip not found' });
    }

    const employee = payroll.employee_id ? await Employee.findById(payroll.employee_id) : null;
    const branch = payroll.branch_id ? await Branch.findById(payroll.branch_id) : null;

    const doc = new PDFDocument({ margin: 50 });
    const filename = `payslip_${employee?.employee_id || payroll.id}_${payroll.month}_${payroll.year}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    doc.pipe(res);

    doc.fontSize(20).text('PRASANGA SHOPPING CENTER', { align: 'center' });
    doc.fontSize(16).text('TimePay - Payment Management System', { align: 'center' });
    doc.fontSize(12).text('SALARY SLIP', { align: 'center', underline: true });
    doc.moveDown(2);

    doc.fontSize(12);
    const leftColumn = 50;
    const rightColumn = 300;

    doc.text('Employee Information:', leftColumn);
    doc.moveDown(0.5);
    doc.text(`Name: ${employee?.first_name || ''} ${employee?.last_name || ''}`, leftColumn);
    doc.text(`Employee ID: ${employee?.employee_id || 'N/A'}`, leftColumn);
    doc.text(`Position: ${employee?.position || 'N/A'}`, leftColumn);
    doc.text(`Department: ${employee?.department || 'N/A'}`, leftColumn);
    doc.text(`Branch: ${branch?.name || 'N/A'}`, leftColumn);

    doc.text(`Pay Period: ${moment().month(payroll.month - 1).format('MMMM')} ${payroll.year}`, rightColumn);
    doc.text(`Generated: ${moment(payroll.created_at).format('DD/MM/YYYY')}`, rightColumn);
    doc.text(`Status: ${(payroll.payment_status || 'draft').toUpperCase()}`, rightColumn);

    doc.moveDown(2);
    doc.fontSize(14).text('EARNINGS', leftColumn, doc.y, { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(10);

    let yPos = doc.y;
    const earnings = [{ label: 'Basic Salary (contract)', amount: Number(payroll.base_salary || 0) }];
    if (Number(payroll.bonus) > 0) earnings.push({ label: 'Bonus', amount: Number(payroll.bonus) });
    if (Number(payroll.overtime_amount) > 0) {
      earnings.push({
        label: `Overtime (${payroll.overtime_hours} hrs)`,
        amount: Number(payroll.overtime_amount)
      });
    }

    earnings.forEach((item) => {
      doc.text(item.label, leftColumn, yPos);
      doc.text(`Rs. ${item.amount.toFixed(2)}`, rightColumn, yPos, { align: 'right' });
      yPos += 15;
    });

    doc.text('Gross Salary:', leftColumn, yPos, { underline: true });
    doc.text(`Rs. ${Number(payroll.gross_salary || 0).toFixed(2)}`, rightColumn, yPos, { align: 'right', underline: true });

    doc.moveDown(2);
    doc.fontSize(14).text('DEDUCTIONS', leftColumn, doc.y, { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(10);

    yPos = doc.y;
    const deductions = [
      {
        label: `EPF Employee (${payroll.epf_employee_percentage}%)`,
        amount: Number(payroll.epf_employee_contribution || 0)
      }
    ];
    if (Number(payroll.leave_deduction_amount) > 0) {
      deductions.push({ label: 'Absent Day Deduction', amount: Number(payroll.leave_deduction_amount) });
    }
    if (Number(payroll.late_deduction_amount) > 0) {
      deductions.push({ label: 'Late Deduction', amount: Number(payroll.late_deduction_amount) });
    }
    if (Number(payroll.early_leave_deduction_amount) > 0) {
      deductions.push({ label: 'Early Leave Deduction', amount: Number(payroll.early_leave_deduction_amount) });
    }

    deductions.forEach((item) => {
      doc.text(item.label, leftColumn, yPos);
      doc.text(`Rs. ${item.amount.toFixed(2)}`, rightColumn, yPos, { align: 'right' });
      yPos += 15;
    });

    doc.text('Total Deductions:', leftColumn, yPos, { underline: true });
    doc.text(`Rs. ${Number(payroll.total_deductions || 0).toFixed(2)}`, rightColumn, yPos, { align: 'right', underline: true });

    doc.moveDown(2);
    doc.fontSize(16).text('NET SALARY:', leftColumn, doc.y, { underline: true });
    doc.text(`Rs. ${Number(payroll.net_salary || 0).toFixed(2)}`, rightColumn, doc.y, { align: 'right', underline: true });

    doc.moveDown(2);
    doc.fontSize(12).text('ATTENDANCE SUMMARY:', leftColumn, doc.y, { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(10);
    doc.text(`Present Days: ${payroll.present_days}`, leftColumn);
    doc.text(`On Leave: ${payroll.leave_days}`, leftColumn);
    doc.text(`Absent Days: ${payroll.absent_days}`, leftColumn);
    doc.text(`Regular Hours: ${payroll.regular_hours}`, rightColumn);
    doc.text(`Overtime Hours: ${payroll.overtime_hours}`, rightColumn);

    doc.end();
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.getPayrollStats = async (req, res) => {
  try {
    const { year, month, branchId } = req.query;

    let filters = {};
    if (year) filters.year = parseInt(year, 10);
    if (month) filters.month = parseInt(month, 10);
    if (branchId) filters.branch_id = branchId;

    const payrolls = await Payroll.findAll(filters);

    const stats = {
      totalPayrolls: payrolls.length,
      totalGrossSalary: payrolls.reduce((sum, p) => sum + Number(p.gross_salary || 0), 0),
      totalNetSalary: payrolls.reduce((sum, p) => sum + Number(p.net_salary || 0), 0),
      totalEPFEmployee: payrolls.reduce((sum, p) => sum + Number(p.epf_employee_contribution || 0), 0),
      totalEPFEmployer: payrolls.reduce((sum, p) => sum + Number(p.epf_employer_contribution || 0), 0),
      totalETF: payrolls.reduce((sum, p) => sum + Number(p.etf_employer_contribution || 0), 0)
    };

    res.json({ success: true, data: stats });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
