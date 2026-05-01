const pool = require('../config/database');
const { env } = require('../config/env');
const monitoringService = require('../services/monitoringService');
const logger = require('../utils/logger');

const getDatabaseStatus = async () => {
  try {
    await Promise.race([
      pool.pingDatabase(),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Database ping timeout')), 2000);
      }),
    ]);

    return true;
  } catch (error) {
    logger.error('Monitoring database ping failed', error);
    return false;
  }
};

const getSafeEnvironmentLabel = () => (env.nodeEnv === 'production' ? 'production' : env.nodeEnv);

exports.getMonitoringSummary = async (_req, res) => {
  try {
    const databaseConnected = await getDatabaseStatus();
    if (!databaseConnected) {
      monitoringService.recordIssue({
        category: 'Database',
        endpoint: '/api/admin/monitoring/summary',
        status: 503,
        message: 'Koneksi database bermasalah.',
      });
    }
    const summary = monitoringService.getSummary({ databaseConnected });

    return res.status(200).json({
      success: true,
      message: 'Ringkasan monitoring berhasil diambil.',
      data: summary,
    });
  } catch (error) {
    logger.error('Get monitoring summary error', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil ringkasan monitoring.',
    });
  }
};

exports.getRecentIssues = async (_req, res) => {
  try {
    return res.status(200).json({
      success: true,
      message: 'Daftar isu terbaru berhasil diambil.',
      data: {
        issues: monitoringService.getRecentIssues(),
      },
    });
  } catch (error) {
    logger.error('Get monitoring recent issues error', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil daftar isu terbaru.',
    });
  }
};

exports.getHealth = async (_req, res) => {
  try {
    const databaseConnected = await getDatabaseStatus();
    if (!databaseConnected) {
      monitoringService.recordIssue({
        category: 'Database',
        endpoint: '/api/admin/monitoring/health',
        status: 503,
        message: 'Koneksi database bermasalah.',
      });
    }
    const health = monitoringService.getHealth({
      databaseConnected,
      environment: getSafeEnvironmentLabel(),
    });

    return res.status(databaseConnected ? 200 : 503).json({
      success: databaseConnected,
      message: databaseConnected ? 'Status sistem sehat.' : 'Database perlu diperiksa.',
      data: health,
    });
  } catch (error) {
    logger.error('Get monitoring health error', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil status kesehatan sistem.',
    });
  }
};
