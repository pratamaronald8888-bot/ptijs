const { env } = require('../config/env');

const featureFlagMiddleware = (flagName, message = 'This route is disabled.') => {
  return (req, res, next) => {
    if (!env[flagName]) {
      return res.status(404).json({
        success: false,
        message,
      });
    }

    next();
  };
};

module.exports = featureFlagMiddleware;
