const User = require('../models/User');
const Employee = require('../models/Employee');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const sendEmail = require('../utils/sendEmail');
const formatEmployee = require('../utils/formatEmployee');
const { formatUser } = require('../utils/formatUser');

const buildUserResponse = async (user) => {
  return formatUser(user);
};

const generateToken = (userId) => {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findByEmail(email);
    
    if (!user || !(await User.comparePassword(password, user.password))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (!user.is_active) {
      return res.status(401).json({ error: 'Account is deactivated' });
    }

    await User.updateLastLogin(user.id);

    const token = generateToken(user.id);
    const userResponse = await buildUserResponse(user);

    res.json({
      token,
      user: userResponse
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.register = async (req, res) => {
  try {
    const { email, password, role, employeeData } = req.body;

    const requestedRole = role || 'employee';
    if (!['employee'].includes(requestedRole)) {
      return res.status(403).json({ error: 'Public registration is limited to employee accounts' });
    }

    const existingUser = await User.findByEmail(email);
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const employeeCount = await Employee.count();
    const employeeId = `EMP${String(employeeCount + 1).padStart(5, '0')}`;

    const employee = await Employee.create({
      ...employeeData,
      employee_id: employeeId
    });

    const user = await User.create({
      email,
      password,
      role: requestedRole,
      employee_id: employee.id
    });

    await Employee.update(employee.id, { user_id: user.id });

    const token = generateToken(user.id);

    res.status(201).json({
      token,
      user: await buildUserResponse(user)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findByEmail(email);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    
    await User.update(user.id, {
      password_reset_token: hashedToken,
      password_reset_expires: new Date(Date.now() + 3600000)
    });

    const resetUrl = `${process.env.CLIENT_URL}/reset-password/${resetToken}`;

    await sendEmail({
      to: email,
      subject: 'Password Reset Request',
      html: `<p>Click <a href="${resetUrl}">here</a> to reset your password. This link will expire in 1 hour.</p>`
    });

    res.json({ message: 'Password reset email sent' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body;

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    
    // Find user with valid reset token
    const users = await User.findAll();
    const user = users.find(u => 
      u.password_reset_token === hashedToken && 
      new Date(u.password_reset_expires) > new Date()
    );

    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    await User.update(user.id, {
      password: password,
      password_reset_token: null,
      password_reset_expires: null
    });

    res.json({ message: 'Password reset successful' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.logout = async (req, res) => {
  try {
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(await buildUserResponse(user));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await User.findById(req.user.userId);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    if (!(await User.comparePassword(currentPassword, user.password))) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    await User.update(user.id, { password: newPassword });

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};