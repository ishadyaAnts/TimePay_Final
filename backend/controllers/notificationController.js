const Notification = require('../models/Notification');
const Employee = require('../models/Employee');

const formatNotification = (row) => ({
  id: row.id,
  type: row.type,
  title: row.title,
  message: row.message,
  priority: row.priority,
  isRead: Boolean(row.is_read),
  createdAt: row.created_at,
  readAt: row.read_at,
  relatedModel: row.related_model,
  relatedId: row.related_id
});

exports.getMyNotifications = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];
    if (!employee) {
      return res.json({ notifications: [], total: 0, hasMore: false });
    }

    const { limit = 20, offset = 0 } = req.query;

    const notifications = await Notification.getRecipientNotifications(employee.id, {
      limit: parseInt(limit, 10),
      offset: parseInt(offset, 10)
    });

    const total = await Notification.countByRecipient(employee.id);

    res.json({
      notifications: notifications.map(formatNotification),
      total,
      hasMore: total > parseInt(offset, 10) + notifications.length
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];
    
    const notification = await Notification.findById(req.params.id);

    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    if (notification.recipient_id !== employee.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updatedNotification = await Notification.markAsRead(req.params.id);

    res.json(formatNotification(updatedNotification));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.markAllAsRead = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];

    await Notification.markAllAsRead(employee.id);

    res.json({ message: 'All notifications marked as read' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.deleteNotification = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];
    
    const notification = await Notification.findById(req.params.id);

    if (!notification) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    if (notification.recipient_id !== employee.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    await Notification.delete(req.params.id);

    res.json({ message: 'Notification deleted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.sendNotification = async (req, res) => {
  try {
    const { recipientId, type, title, message, priority } = req.body;

    const senderEmployees = await Employee.findAll({ user_id: req.user.userId });
    const sender = senderEmployees[0];

    const notification = await Notification.create({
      recipient_id: recipientId,
      sender_id: sender.id,
      type,
      title,
      message,
      priority: priority || 'medium'
    });

    res.status(201).json(notification);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.broadcastNotification = async (req, res) => {
  try {
    const { type, title, message, priority, department, role } = req.body;

    const senderEmployees = await Employee.findAll({ user_id: req.user.userId });
    const sender = senderEmployees[0];

    let filters = { status: 'active' };
    if (department) filters.department = department;

    const employees = await Employee.findAll(filters);

    let targetEmployees = employees;
    if (role) {
      targetEmployees = employees.filter(emp => emp.role === role);
    }

    const notifications = [];

    for (const employee of targetEmployees) {
      const notification = await Notification.create({
        recipient_id: employee.id,
        sender_id: sender?.id,
        type: type || 'announcement',
        title,
        message,
        priority: priority || 'medium'
      });
      notifications.push(notification);
    }

    res.json({ 
      message: 'Notification broadcast successfully',
      recipientCount: targetEmployees.length 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getUnreadCount = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];

    if (!employee) {
      return res.json({ count: 0 });
    }

    const count = await Notification.getUnreadCount(employee.id);

    res.json({ count });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};