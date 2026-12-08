const express = require('express');
const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const { authGuard, JWT_SECRET } = require('../middleware/authGuard');

const router = express.Router();

function signToken(user) {
  return jwt.sign(
    {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      name: user.name,
    },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
  );
}

// POST /api/v1/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body;
    // Always enforce role: 'patient' regardless of any role sent by client
    const user = await User.create({
      name,
      email,
      password,
      phone,
      role: 'patient',
    });

    const token = signToken(user);
    return res.status(201).json({
      success: true,
      token,
      role: user.role,
      user: user.toJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/v1/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.',
      });
    }

    const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select(
      '+password'
    );
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const token = signToken(user);
    return res.json({
      success: true,
      token,
      role: user.role,
      user: user.toJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/auth/me
router.get('/me', authGuard, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }
    return res.json({
      success: true,
      user,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
