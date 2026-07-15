const Payment = require('../models/Payment');
const Payroll = require('../models/Payroll');
const Employee = require('../models/Employee');
const Notification = require('../models/Notification');

exports.initiatePayment = async (req, res) => {
  try {
    const { payrollId, paymentMethod, bankDetails, notes } = req.body;

    const payroll = await Payroll.findById(payrollId);

    if (!payroll) {
      return res.status(404).json({ 
        success: false,
        error: 'Payroll not found' 
      });
    }

    if (payroll.payment_status !== 'approved') {
      return res.status(400).json({ 
        success: false,
        error: 'Payroll must be approved before payment can be initiated' 
      });
    }

    // Check if payment already exists
    const existingPayments = await Payment.findAll({ payroll_id: payrollId });
    if (existingPayments.length > 0) {
      return res.status(400).json({ 
        success: false,
        error: 'Payment already initiated for this payroll' 
      });
    }

    // Set payment gateway based on method
    let paymentGateway = 'manual';
    if (paymentMethod === 'online') {
      paymentGateway = 'payhere';
    } else if (paymentMethod === 'bank_transfer') {
      paymentGateway = 'bank_api';
    }

    const payment = await Payment.create({
      payroll_id: payrollId,
      employee_id: payroll.employee_id,
      branch_id: payroll.branch_id,
      amount: payroll.net_salary,
      payment_method: paymentMethod,
      payment_gateway: paymentGateway,
      bank_details: bankDetails ? JSON.stringify(bankDetails) : null,
      notes,
      processed_by: req.user.userId,
      metadata: JSON.stringify({
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      })
    });

    res.status(201).json({
      success: true,
      data: payment,
      message: 'Payment initiated successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.processPayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { transactionId, reference, gatewayResponse } = req.body;

    const payment = await Payment.findById(id);

    if (!payment) {
      return res.status(404).json({ 
        success: false,
        error: 'Payment not found' 
      });
    }

    if (payment.status !== 'pending') {
      return res.status(400).json({ 
        success: false,
        error: 'Payment has already been processed' 
      });
    }

    const updatedPayment = await Payment.update(id, {
      status: 'processing',
      processed_at: new Date(),
      transaction_id: transactionId,
      reference: reference,
      gateway_response: gatewayResponse ? JSON.stringify(gatewayResponse) : null
    });

    res.json({
      success: true,
      data: updatedPayment,
      message: 'Payment processing initiated'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.completePayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { transactionId, reference, gatewayResponse } = req.body;

    const payment = await Payment.findById(id);

    if (!payment) {
      return res.status(404).json({ 
        success: false,
        error: 'Payment not found' 
      });
    }

    if (!['pending', 'processing'].includes(payment.status)) {
      return res.status(400).json({ 
        success: false,
        error: 'Payment cannot be completed in current status' 
      });
    }

    const updatedPayment = await Payment.update(id, {
      status: 'completed',
      completed_at: new Date(),
      approved_by: req.user.userId,
      approval_date: new Date(),
      transaction_id: transactionId || payment.transaction_id,
      reference: reference || payment.reference,
      gateway_response: gatewayResponse ? JSON.stringify(gatewayResponse) : payment.gateway_response
    });

    // Update payroll status
    await Payroll.update(payment.payroll_id, {
      payment_status: 'paid',
      payment_date: new Date(),
      payment_reference: reference || transactionId
    });

    // Send notification to employee
    const employee = await Employee.findById(payment.employee_id);
    if (employee && employee.user_id) {
      await Notification.create({
        recipient_id: employee.user_id,
        type: 'payment',
        title: 'Salary Payment Completed',
        message: `Your salary payment of Rs. ${payment.amount.toFixed(2)} has been completed successfully`,
        related_model: 'Payment',
        related_id: payment.id
      });
    }

    res.json({
      success: true,
      data: updatedPayment,
      message: 'Payment completed successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.failPayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason, gatewayResponse } = req.body;

    const payment = await Payment.findById(id);

    if (!payment) {
      return res.status(404).json({ 
        success: false,
        error: 'Payment not found' 
      });
    }

    if (!['pending', 'processing'].includes(payment.status)) {
      return res.status(400).json({ 
        success: false,
        error: 'Payment cannot be failed in current status' 
      });
    }

    const updatedPayment = await Payment.update(id, {
      status: 'failed',
      failed_at: new Date(),
      failure_reason: reason,
      gateway_response: gatewayResponse ? JSON.stringify(gatewayResponse) : null
    });

    // Send notification to admin/HR
    await Notification.create({
      recipient_id: req.user.userId,
      type: 'payment_failed',
      title: 'Payment Failed',
      message: `Payment failed. Reason: ${reason}`,
      related_model: 'Payment',
      related_id: payment.id
    });

    res.json({
      success: true,
      data: updatedPayment,
      message: 'Payment marked as failed'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getAllPayments = async (req, res) => {
  try {
    const { status, paymentMethod, branchId, startDate, endDate } = req.query;
    
    let filters = {};
    
    if (status) filters.status = status;
    if (paymentMethod) filters.payment_method = paymentMethod;
    if (branchId) filters.branch_id = branchId;

    if (startDate && endDate) {
      filters.start_date = startDate;
      filters.end_date = endDate;
    }

    const payments = await Payment.findAll(filters);

    // Populate employee, branch, payroll, processedBy, approvedBy
    for (const payment of payments) {
      if (payment.employee_id) {
        payment.employee = await Employee.findById(payment.employee_id);
      }
      if (payment.branch_id) {
        payment.branch = await Employee.findById(payment.branch_id);
      }
      if (payment.payroll_id) {
        payment.payroll = await Payroll.findById(payment.payroll_id);
      }
    }

    res.json({
      success: true,
      data: payments
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getPaymentById = async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id);

    if (!payment) {
      return res.status(404).json({ 
        success: false,
        error: 'Payment not found' 
      });
    }

    // Populate related data
    if (payment.employee_id) {
      payment.employee = await Employee.findById(payment.employee_id);
    }
    if (payment.branch_id) {
      payment.branch = await Employee.findById(payment.branch_id);
    }
    if (payment.payroll_id) {
      payment.payroll = await Payroll.findById(payment.payroll_id);
    }

    res.json({
      success: true,
      data: payment
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getEmployeePayments = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];
    if (!employee) {
      return res.status(404).json({ 
        success: false,
        error: 'Employee not found' 
      });
    }

    const payments = await Payment.findAll({ employee_id: employee.id });

    // Populate branch and payroll
    for (const payment of payments) {
      if (payment.branch_id) {
        payment.branch = await Employee.findById(payment.branch_id);
      }
      if (payment.payroll_id) {
        payment.payroll = await Payroll.findById(payment.payroll_id);
      }
    }

    res.json({
      success: true,
      data: payments
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getPaymentStats = async (req, res) => {
  try {
    const { year, month, branchId } = req.query;
    
    let filters = {};
    
    if (year) {
      if (month) {
        const start = new Date(year, month - 1, 1);
        const end = new Date(year, month, 0);
        filters.start_date = start.toISOString().split('T')[0];
        filters.end_date = end.toISOString().split('T')[0];
      } else {
        filters.start_date = `${year}-01-01`;
        filters.end_date = `${year}-12-31`;
      }
    }
    
    if (branchId) {
      filters.branch_id = branchId;
    }

    const payments = await Payment.findAll(filters);

    const stats = {
      totalPayments: payments.length,
      totalAmount: payments.reduce((sum, p) => sum + (p.amount || 0), 0),
      completedPayments: payments.filter(p => p.status === 'completed').length,
      completedAmount: payments.filter(p => p.status === 'completed').reduce((sum, p) => sum + (p.amount || 0), 0),
      pendingPayments: payments.filter(p => p.status === 'pending').length,
      pendingAmount: payments.filter(p => p.status === 'pending').reduce((sum, p) => sum + (p.amount || 0), 0),
      failedPayments: payments.filter(p => p.status === 'failed').length,
      failedAmount: payments.filter(p => p.status === 'failed').reduce((sum, p) => sum + (p.amount || 0), 0)
    };

    const methodStats = {};
    payments.forEach(payment => {
      const method = payment.payment_method;
      if (!methodStats[method]) {
        methodStats[method] = { count: 0, totalAmount: 0 };
      }
      methodStats[method].count++;
      methodStats[method].totalAmount += payment.amount || 0;
    });

    res.json({
      success: true,
      data: {
        summary: stats,
        byMethod: Object.keys(methodStats).map(method => ({
          _id: method,
          count: methodStats[method].count,
          totalAmount: methodStats[method].totalAmount
        }))
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.retryPayment = async (req, res) => {
  try {
    const { id } = req.params;

    const payment = await Payment.findById(id);

    if (!payment) {
      return res.status(404).json({ 
        success: false,
        error: 'Payment not found' 
      });
    }

    if (payment.status !== 'failed') {
      return res.status(400).json({ 
        success: false,
        error: 'Only failed payments can be retried' 
      });
    }

    const updatedPayment = await Payment.update(id, {
      status: 'pending',
      failed_at: null,
      failure_reason: null,
      processed_by: req.user.userId,
      gateway_response: null
    });

    res.json({
      success: true,
      data: updatedPayment,
      message: 'Payment retry initiated'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};