const db = require('../config/database');

const loadAuthenticatedUser = async (userId) => {
  const [rows] = await db.query(
    'SELECT id, role, status, is_donor FROM users WHERE id = ? LIMIT 1',
    [userId]
  );
  return rows[0] || null;
};

const requireActiveDonor = async (req, res, next) => {
  try {
    const userId = Number.parseInt(req.user?.id, 10);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Pengguna belum terautentikasi.',
      });
    }

    const user = await loadAuthenticatedUser(userId);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Pengguna terautentikasi tidak ditemukan.',
      });
    }

    if (user.status && user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Hanya pengguna aktif yang dapat mengakses fitur donatur.',
      });
    }

    if (!Boolean(user.is_donor)) {
      return res.status(403).json({
        success: false,
        message: 'Hanya donatur aktif yang dapat mengakses fitur ini.',
      });
    }

    req.currentUser = {
      id: user.id,
      role: user.role,
      status: user.status,
      is_donor: Boolean(user.is_donor),
    };

    next();
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Gagal memvalidasi akses donatur.',
    });
  }
};

module.exports = {
  requireActiveDonor,
};
