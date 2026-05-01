const mysql = require('mysql2/promise');
const { env } = require('./env');
const logger = require('../utils/logger');

const pool = mysql.createPool({
  host: env.db.host,
  user: env.db.user,
  password: env.db.password,
  database: env.db.name,
  port: env.db.port,
  dateStrings: true,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
});

const testConnection = async () => {
  try {
    const connection = await pool.getConnection();
    logger.info('MySQL database connected successfully');
    connection.release();
  } catch (error) {
    logger.error('Database connection error', error, {
      host: env.db.host,
      port: env.db.port,
      database: env.db.name,
    });
    process.exit(1);
  }
};

const pingDatabase = async () => {
  const connection = await pool.getConnection();

  try {
    await connection.query('SELECT 1');
    return true;
  } finally {
    connection.release();
  }
};

if (env.nodeEnv !== 'test') {
  testConnection();
}

module.exports = Object.assign(pool, {
  pingDatabase,
  testConnection,
});
