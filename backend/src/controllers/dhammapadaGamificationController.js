const db = require('../config/database');
const dhammapadaGamificationService = require('../services/dhammapadaGamificationService');

const parsePositiveInt = (value) => {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const ensurePostExists = async (postId, connection = db) => {
  const [rows] = await connection.query('SELECT id FROM dhammapada_posts WHERE id = ? LIMIT 1', [postId]);
  return rows.length > 0;
};

exports.trackDailyRead = async (req, res, next) => {
  const connection = await db.getConnection();

  try {
    const postId = parsePositiveInt(req.params.postId);
    if (!postId) {
      connection.release();
      return res.status(400).json({ success: false, message: 'postId tidak valid.' });
    }

    const postExists = await ensurePostExists(postId, connection);
    if (!postExists) {
      connection.release();
      return res.status(404).json({ success: false, message: 'Post Dhammapada tidak ditemukan.' });
    }

    await connection.beginTransaction();
    const result = await dhammapadaGamificationService.recordActivity({
      userId: req.user.id,
      postId,
      activityType: dhammapadaGamificationService.ACTIVITY_TYPES.READ_DAILY,
      connection,
    });
    await connection.commit();
    connection.release();

    return res.status(200).json({
      success: true,
      message: 'Aktivitas membaca Dhammapada berhasil dicatat.',
      data: result,
    });
  } catch (error) {
    await connection.rollback();
    connection.release();
    next(error);
  }
};

exports.getMyGamification = async (req, res, next) => {
  try {
    const data = await dhammapadaGamificationService.getUserStatsSnapshot(req.user.id);
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
};

exports.getMyStats = exports.getMyGamification;
