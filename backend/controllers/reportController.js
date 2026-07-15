const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const Leave = require('../models/Leave');
const Payroll = require('../models/Payroll');
const ExcelJS = require('exceljs');

exports.getEmployeeSummary = async (req, res) => {
  try {
    const totalEmployees = await Employee.count();
    const activeEmployees = await Employee.count({ status: 'active' });
    const inactiveEmployees = await Employee.count({ status: 'inactive' });
    const onLeaveEmployees = await Employee.count({ status: 'on-leave' });

    const allEmployees = await Employee.findAll();
    
    const departmentWise = {};
    const positionWise = {};
    const genderDistribution = {};

    allEmployees.forEach(emp => {
      const dept = emp.department;
      if (dept) {
        departmentWise[dept] = (departmentWise[dept] || 0) + 1;
      }

      const position = emp.position;
      if (position) {
        positionWise[position] = (positionWise[position] || 0) + 1;
      }

      const gender = emp.gender;
      if (gender) {
        genderDistribution[gender] = (genderDistribution[gender] || 0) + 1;
      }
    });

    res.json({
      totalEmployees,
      activeEmployees,
      inactiveEmployees,
      onLeaveEmployees,
      departmentWise: Object.keys(departmentWise).map(key => ({ _id: key, count: departmentWise[key] })),
      positionWise: Object.keys(positionWise).map(key => ({ _id: key, count: positionWise[key] })),
      genderDistribution: Object.keys(genderDistribution).map(key => ({ _id: key, count: genderDistribution[key] }))
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getAttendanceSummary = async (req, res) => {
  try {
    const { month, year } = req.query;
    
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const endDate = new Date(year, month, 0).toISOString().split('T')[0];

    const attendance = await Attendance.findAll({
      start_date: startDate,
      end_date: endDate
    });

    // Populate employee data
    for (const record of attendance) {
      if (record.employee_id) {
        record.employee = await Employee.findById(record.employee_id);
      }
    }

    const summary = {
      totalPresent: 0,
      totalAbsent: 0,
      totalHalfDay: 0,
      totalOnLeave: 0,
      totalOvertime: 0,
      departmentWise: {}
    };

    attendance.forEach(record => {
      const statusKey = record.status.charAt(0).toUpperCase() + record.status.slice(1).replace(/-/g, '');
      summary[`total${statusKey}`]++;
      summary.totalOvertime += record.overtime_hours || 0;

      const dept = record.employee?.department;
      if (dept) {
        if (!summary.departmentWise[dept]) {
          summary.departmentWise[dept] = {
            present: 0,
            absent: 0,
            halfDay: 0,
            onLeave: 0
          };
        }
        const statusKey2 = record.status.replace(/-/g, '');
        summary.departmentWise[dept][statusKey2]++;
      }
    });

    res.json(summary);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getLeaveSummary = async (req, res) => {
  try {
    const { year } = req.query;
    
    const startDate = `${year}-01-01`;
    const endDate = `${year}-12-31`;

    const leaves = await Leave.findAll({
      start_date: startDate,
      end_date: endDate
    });

    // Populate employee data
    for (const leave of leaves) {
      if (leave.employee_id) {
        leave.employee = await Employee.findById(leave.employee_id);
      }
    }

    const summary = {
      totalRequests: leaves.length,
      pending: 0,
      approved: 0,
      rejected: 0,
      cancelled: 0,
      byType: {},
      byDepartment: {}
    };

    leaves.forEach(leave => {
      summary[leave.status]++;
      
      if (!summary.byType[leave.leave_type]) {
        summary.byType[leave.leave_type] = 0;
      }
      summary.byType[leave.leave_type]++;

      const dept = leave.employee?.department;
      if (dept) {
        if (!summary.byDepartment[dept]) {
          summary.byDepartment[dept] = {
            total: 0,
            approved: 0,
            pending: 0,
            rejected: 0
          };
        }
        summary.byDepartment[dept].total++;
        summary.byDepartment[dept][leave.status]++;
      }
    });

    res.json(summary);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getPayrollSummary = async (req, res) => {
  try {
    const { month, year } = req.query;
    
    let filters = {};
    if (month) filters.month = parseInt(month);
    if (year) filters.year = parseInt(year);

    const payrolls = await Payroll.findAll(filters);

    // Populate employee data
    for (const payroll of payrolls) {
      if (payroll.employee_id) {
        payroll.employee = await Employee.findById(payroll.employee_id);
      }
    }

    const summary = {
      totalPayrolls: payrolls.length,
      totalAmount: 0,
      totalTax: 0,
      totalBonus: 0,
      totalOvertime: 0,
      pending: 0,
      paid: 0,
      cancelled: 0,
      departmentWise: {}
    };

    payrolls.forEach(payroll => {
      summary.totalAmount += payroll.net_salary || 0;
      summary.totalTax += payroll.tax || 0;
      summary.totalBonus += payroll.bonus || 0;
      summary.totalOvertime += payroll.overtime_amount || 0;
      summary[payroll.payment_status]++;

      const dept = payroll.employee?.department;
      if (dept) {
        if (!summary.departmentWise[dept]) {
          summary.departmentWise[dept] = {
            count: 0,
            totalAmount: 0,
            avgSalary: 0
          };
        }
        summary.departmentWise[dept].count++;
        summary.departmentWise[dept].totalAmount += payroll.net_salary || 0;
      }
    });

    Object.keys(summary.departmentWise).forEach(dept => {
      summary.departmentWise[dept].avgSalary = 
        summary.departmentWise[dept].totalAmount / summary.departmentWise[dept].count;
    });

    res.json(summary);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getDepartmentWiseReport = async (req, res) => {
  try {
    const allEmployees = await Employee.findAll();
    const departments = [...new Set(allEmployees.map(e => e.department).filter(d => d))];
    
    const report = [];
    const currentMonth = new Date().getMonth() + 1;
    const currentYear = new Date().getFullYear();

    for (const dept of departments) {
      const employees = allEmployees.filter(e => e.department === dept);
      const employeeIds = employees.map(e => e.id);

      const attendance = await Attendance.findAll({
        employee_id: employeeIds,
        start_date: `${currentYear}-${String(currentMonth).padStart(2, '0')}-01`,
        end_date: new Date(currentYear, currentMonth, 0).toISOString().split('T')[0]
      });

      const leaves = await Leave.findAll({
        employee_id: employeeIds,
        status: 'approved',
        start_date: `${currentYear}-01-01`,
        end_date: `${currentYear}-12-31`
      });

      const payrolls = await Payroll.findAll({
        employee_id: employeeIds,
        month: currentMonth,
        year: currentYear
      });

      report.push({
        department: dept,
        totalEmployees: employees.length,
        activeEmployees: employees.filter(e => e.status === 'active').length,
        avgAttendance: employees.length > 0 ? attendance.filter(a => a.status === 'present').length / employees.length : 0,
        totalLeavesThisYear: leaves.length,
        totalPayrollCost: payrolls.reduce((sum, p) => sum + (p.net_salary || 0), 0)
      });
    }

    res.json(report);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getPerformanceReport = async (req, res) => {
  try {
    const { employeeId, startDate, endDate } = req.query;
    
    let filters = {};
    if (employeeId) filters.id = employeeId;

    const employees = await Employee.findAll(filters);
    
    const report = [];

    for (const employee of employees) {
      let attendanceFilters = { employee_id: employee.id };
      if (startDate && endDate) {
        attendanceFilters.start_date = startDate;
        attendanceFilters.end_date = endDate;
      }

      const attendance = await Attendance.findAll(attendanceFilters);
      const leaves = await Leave.findAll({
        employee_id: employee.id,
        status: 'approved'
      });

      const totalDays = attendance.length;
      const presentDays = attendance.filter(a => a.status === 'present').length;
      const attendanceRate = totalDays > 0 ? (presentDays / totalDays) * 100 : 0;
      const totalOvertime = attendance.reduce((sum, a) => sum + (a.overtime_hours || 0), 0);

      report.push({
        employee: {
          id: employee.id,
          name: `${employee.first_name} ${employee.last_name}`,
          employeeId: employee.employee_id,
          department: employee.department,
          position: employee.position
        },
        attendance: {
          rate: attendanceRate.toFixed(2),
          presentDays,
          totalDays,
          overtime: totalOvertime
        },
        leaves: {
          taken: leaves.length,
          balance: employee.annual_leave || 0
        }
      });
    }

    res.json(report);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.exportEmployeeReport = async (req, res) => {
  try {
    const employees = await Employee.findAll();

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Employees');

    worksheet.columns = [
      { header: 'Employee ID', key: 'employeeId', width: 15 },
      { header: 'First Name', key: 'firstName', width: 15 },
      { header: 'Last Name', key: 'lastName', width: 15 },
      { header: 'Email', key: 'email', width: 25 },
      { header: 'Department', key: 'department', width: 20 },
      { header: 'Position', key: 'position', width: 20 },
      { header: 'Joining Date', key: 'joiningDate', width: 15 },
      { header: 'Status', key: 'status', width: 12 },
      { header: 'Base Salary', key: 'salary', width: 15 }
    ];

    employees.forEach(emp => {
      worksheet.addRow({
        employeeId: emp.employee_id,
        firstName: emp.first_name,
        lastName: emp.last_name,
        email: emp.email,
        department: emp.department,
        position: emp.position,
        joiningDate: emp.joining_date,
        status: emp.status,
        salary: emp.base_salary
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=employees.xlsx');

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.exportAttendanceReport = async (req, res) => {
  try {
    const { month, year } = req.query;
    
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const endDate = new Date(year, month, 0).toISOString().split('T')[0];

    const attendance = await Attendance.findAll({
      start_date: startDate,
      end_date: endDate
    });

    // Populate employee data
    for (const record of attendance) {
      if (record.employee_id) {
        record.employee = await Employee.findById(record.employee_id);
      }
    }

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Attendance');

    worksheet.columns = [
      { header: 'Date', key: 'date', width: 15 },
      { header: 'Employee ID', key: 'employeeId', width: 15 },
      { header: 'Name', key: 'name', width: 25 },
      { header: 'Department', key: 'department', width: 20 },
      { header: 'Clock In', key: 'clockIn', width: 15 },
      { header: 'Clock Out', key: 'clockOut', width: 15 },
      { header: 'Status', key: 'status', width: 12 },
      { header: 'Total Hours', key: 'totalHours', width: 12 },
      { header: 'Overtime', key: 'overtime', width: 12 }
    ];

    attendance.forEach(record => {
      worksheet.addRow({
        date: record.date,
        employeeId: record.employee?.employee_id,
        name: `${record.employee?.first_name} ${record.employee?.last_name}`,
        department: record.employee?.department,
        clockIn: record.clock_in,
        clockOut: record.clock_out,
        status: record.status,
        totalHours: record.regular_hours,
        overtime: record.overtime_hours
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=attendance_${month}_${year}.xlsx`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.exportPayrollReport = async (req, res) => {
  try {
    const { month, year } = req.query;
    
    let filters = {};
    if (month) filters.month = parseInt(month);
    if (year) filters.year = parseInt(year);

    const payrolls = await Payroll.findAll(filters);

    // Populate employee data
    for (const payroll of payrolls) {
      if (payroll.employee_id) {
        payroll.employee = await Employee.findById(payroll.employee_id);
      }
    }

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Payroll');

    worksheet.columns = [
      { header: 'Employee ID', key: 'employeeId', width: 15 },
      { header: 'Name', key: 'name', width: 25 },
      { header: 'Department', key: 'department', width: 20 },
      { header: 'Month/Year', key: 'period', width: 15 },
      { header: 'Base Salary', key: 'baseSalary', width: 15 },
      { header: 'Allowances', key: 'allowances', width: 15 },
      { header: 'Deductions', key: 'deductions', width: 15 },
      { header: 'Bonus', key: 'bonus', width: 12 },
      { header: 'Tax', key: 'tax', width: 12 },
      { header: 'Net Salary', key: 'netSalary', width: 15 },
      { header: 'Status', key: 'status', width: 12 }
    ];

    payrolls.forEach(payroll => {
      const allowances = payroll.allowances ? JSON.parse(payroll.allowances) : [];
      const deductions = payroll.deductions ? JSON.parse(payroll.deductions) : [];
      const totalAllowances = allowances.reduce((sum, a) => sum + (a.amount || 0), 0);
      const totalDeductions = deductions.reduce((sum, d) => sum + (d.amount || 0), 0);

      worksheet.addRow({
        employeeId: payroll.employee?.employee_id,
        name: `${payroll.employee?.first_name} ${payroll.employee?.last_name}`,
        department: payroll.employee?.department,
        period: `${payroll.month}/${payroll.year}`,
        baseSalary: payroll.base_salary,
        allowances: totalAllowances,
        deductions: totalDeductions,
        bonus: payroll.bonus,
        tax: payroll.tax,
        netSalary: payroll.net_salary,
        status: payroll.payment_status
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=payroll_${month}_${year}.xlsx`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};