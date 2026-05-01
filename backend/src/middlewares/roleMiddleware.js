/**
 * Middleware to verify user role
 * Only allows specific roles to access protected routes
 * Must be used AFTER authMiddleware
 */
const roleMiddleware = (allowedRoles) => {
  return (req, res, next) => {
    // Check if user is authenticated (authMiddleware should run first)
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Pengguna belum terautentikasi.',
      });
    }

    // Check if user role is in allowed roles
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Hanya ${allowedRoles.join(' atau ')} yang dapat mengakses rute ini.`,
      });
    }

    next();
  };
};

module.exports = roleMiddleware;
