const express = require('express');
const router = express.Router();
const leaveController = require('../controllers/leaveController');
const { auth, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

const managers = ['admin', 'hr_manager', 'branch_manager'];

router.use(auth);

// Employee: view own leave history only
router.get('/my-leaves', leaveController.getMyLeaves);

// Managers: create leave on behalf of employee (optional sick leave document)
router.post('/apply-on-behalf', authorize(...managers), upload.single('leaveDocument'), leaveController.applyOnBehalf);

// Managers: view and process leave requests
router.get('/all', authorize(...managers), leaveController.getAllLeaves);
router.get('/pending', authorize(...managers), leaveController.getPendingLeaves);
router.put('/:id/approve', authorize(...managers), leaveController.approveLeave);
router.put('/:id/reject', authorize(...managers), leaveController.rejectLeave);
router.get('/employee/:employeeId', authorize(...managers), leaveController.getEmployeeLeaves);

// Disabled self-service
router.post('/apply', leaveController.applyLeave);
router.put('/:id/cancel', leaveController.cancelLeave);
router.get('/balance', leaveController.getLeaveBalance);

// Configuration (admin/owner)
router.get('/configurations', authorize('admin', 'owner', 'hr_manager'), leaveController.getLeaveConfigurations);
router.post('/configurations', authorize('admin', 'owner'), leaveController.createLeaveConfiguration);
router.put('/configurations/:id', authorize('admin', 'owner'), leaveController.updateLeaveConfiguration);
router.get('/stats', authorize('admin', 'owner', 'accountant', 'hr_manager', 'branch_manager'), leaveController.getLeaveStats);

module.exports = router;
