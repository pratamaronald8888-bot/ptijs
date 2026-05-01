const db = require('../config/database');
const sadhuStreakService = require('../services/sadhuStreakService');

const normalizePositiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const getLeaderboardJoinClause = (ownerColumn) =>
  ownerColumn === 'member_id'
    ? 'JOIN member_profiles mp ON ss.member_id = mp.id JOIN users u ON mp.user_id = u.id'
    : 'JOIN users u ON ss.user_id = u.id';

const getLeaderboardOrderClause = (columns) =>
  `ss.${columns.current} DESC, ss.${columns.longest} DESC, ss.${columns.lastAttendance} DESC, u.full_name ASC`;

const getLeaderboardSelectClause = (columns) =>
  `u.id,
   u.email,
   u.full_name,
   ss.${columns.current} AS current_streak,
   ss.${columns.longest} AS longest_streak,
   ss.${columns.lastAttendance} AS last_attendance_date,
   ss.${columns.lifePoints} AS life_points_balance`;

exports.getStreak = async (req, res) => {
  try {
    const data = await sadhuStreakService.getStreakSnapshotForUser(req.user.id);

    res.json({
      success: true,
      data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil data streak.',
    });
  }
};

exports.useLifePoint = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const missedSessionId = Number(req.body?.missed_session_id);

    if (!Number.isInteger(missedSessionId) || missedSessionId <= 0) {
      connection.release();
      return res.status(400).json({
        success: false,
        message: 'missed_session_id wajib valid.',
      });
    }

    await connection.beginTransaction();
    const data = await sadhuStreakService.useLifePoint(req.user.id, missedSessionId, connection);
    await connection.commit();
    connection.release();

    res.json({
      success: true,
      message: 'Life Point berhasil dipakai untuk menjaga streak.',
      data,
    });
  } catch (error) {
    await connection.rollback();
    connection.release();
    res.status(400).json({
      success: false,
      message: error.message || 'Gagal memakai Life Point.',
    });
  }
};

exports.declineLifePoint = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const missedSessionId = Number(req.body?.missed_session_id);

    if (!Number.isInteger(missedSessionId) || missedSessionId <= 0) {
      connection.release();
      return res.status(400).json({
        success: false,
        message: 'missed_session_id wajib valid.',
      });
    }

    await connection.beginTransaction();
    const data = await sadhuStreakService.declineLifePoint(req.user.id, missedSessionId, connection);
    await connection.commit();
    connection.release();

    res.json({
      success: true,
      message: 'Semua Life Point berhasil dihanguskan sesuai keputusan member.',
      data,
    });
  } catch (error) {
    await connection.rollback();
    connection.release();
    res.status(400).json({
      success: false,
      message: error.message || 'Gagal menyimpan keputusan Life Point.',
    });
  }
};

exports.resetStreak = async (req, res) => {
  try {
    const columns = await sadhuStreakService.getStreakColumns();
    const ownerId = await sadhuStreakService.getStreakOwnerId(req.user.id, columns.owner);

    if (!ownerId || !columns.current || !columns.longest) {
      return res.json({
        success: true,
        message: 'Streak berhasil direset.',
        data: {
          current_streak: 0,
          longest_streak: 0,
        },
      });
    }

    const [streaks] = await db.query(
      `SELECT
         ${columns.longest} AS longest_streak,
         ${columns.lifePoints} AS life_points_balance
       FROM sadhu_streaks
       WHERE ${columns.owner} = ?`,
      [ownerId]
    );

    const longestStreak = streaks.length > 0 ? Number(streaks[0].longest_streak || 0) : 0;
    const lifePointsBalance = streaks.length > 0 ? Number(streaks[0].life_points_balance || 0) : 0;

    await db.query(
      `UPDATE sadhu_streaks
       SET ${columns.current} = 0,
           ${columns.longest} = ?,
           updated_at = NOW()
       WHERE ${columns.owner} = ?`,
      [longestStreak, ownerId]
    );

    res.json({
      success: true,
      message: 'Streak berhasil direset.',
      data: {
        current_streak: 0,
        longest_streak: longestStreak,
        life_points_balance: lifePointsBalance,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mereset streak.',
    });
  }
};

exports.getAllStreaks = async (req, res) => {
  try {
    const page = normalizePositiveInt(req.query.page, 1);
    const limit = normalizePositiveInt(req.query.limit, 10);
    const offset = (page - 1) * limit;
    await sadhuStreakService.ensureSchema();
    const columns = await sadhuStreakService.getStreakColumns();

    const joinClause = getLeaderboardJoinClause(columns.owner);

    const [rows] = await db.query(
      `SELECT
         ss.*,
         u.email,
         u.full_name,
         ss.${columns.current} AS current_streak,
         ss.${columns.longest} AS longest_streak,
         ss.${columns.lastAttendance} AS last_attendance_date,
         ss.${columns.lifePoints} AS life_points_balance,
         ss.${columns.rewardedSprout} AS rewarded_sprout,
         ss.${columns.rewardedTree} AS rewarded_tree,
         ss.${columns.rewardedBodhi} AS rewarded_bodhi
       FROM sadhu_streaks ss
       ${joinClause}
       ORDER BY ss.${columns.current} DESC, ss.${columns.longest} DESC, u.full_name ASC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    const [count] = await db.query('SELECT COUNT(*) as total FROM sadhu_streaks');

    res.json({
      success: true,
      data: rows.map((row) => ({
        ...row,
        current_streak: Number(row.current_streak || 0),
        longest_streak: Number(row.longest_streak || 0),
        life_points_balance: Number(row.life_points_balance || 0),
        rewarded_sprout: Boolean(row.rewarded_sprout),
        rewarded_tree: Boolean(row.rewarded_tree),
        rewarded_bodhi: Boolean(row.rewarded_bodhi),
      })),
      pagination: {
        total: count[0].total,
        page,
        limit,
        pages: Math.ceil(count[0].total / limit),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil daftar streak.',
    });
  }
};

exports.getTopStreaks = async (req, res) => {
  try {
    const limit = normalizePositiveInt(req.params.limit || req.query.limit, 10);
    await sadhuStreakService.ensureSchema();
    const columns = await sadhuStreakService.getStreakColumns();
    const joinClause = getLeaderboardJoinClause(columns.owner);
    const orderClause = getLeaderboardOrderClause(columns);
    const selectClause = getLeaderboardSelectClause(columns);

    const [rows] = await db.query(
      `SELECT
         ${selectClause}
       FROM sadhu_streaks ss
       ${joinClause}
       WHERE ss.${columns.current} > 0
       ORDER BY ${orderClause}
       LIMIT ?`,
      [limit]
    );

    res.json({
      success: true,
      data: rows.map((row) => ({
        ...row,
        current_streak: Number(row.current_streak || 0),
        longest_streak: Number(row.longest_streak || 0),
        life_points_balance: Number(row.life_points_balance || 0),
      })),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil top streak.',
    });
  }
};

exports.getLeaderboard = async (req, res) => {
  try {
    const limit = normalizePositiveInt(req.query.limit, 10);
    await sadhuStreakService.ensureSchema();
    const columns = await sadhuStreakService.getStreakColumns();
    const ownerId = await sadhuStreakService.getStreakOwnerId(req.user.id, columns.owner);
    const joinClause = getLeaderboardJoinClause(columns.owner);
    const orderClause = getLeaderboardOrderClause(columns);
    const selectClause = getLeaderboardSelectClause(columns);

    const [topRows] = await db.query(
      `SELECT
         ranked.*
       FROM (
         SELECT
           ${selectClause},
           ROW_NUMBER() OVER (ORDER BY ${orderClause}) AS rank_position
         FROM sadhu_streaks ss
         ${joinClause}
         WHERE ss.${columns.current} > 0
       ) ranked
       WHERE ranked.rank_position <= ?
       ORDER BY ranked.rank_position ASC`,
      [limit]
    );

    const [countRows] = await db.query(
      `SELECT COUNT(*) AS total
       FROM sadhu_streaks
       WHERE ${columns.current} > 0`
    );

    let myEntry = null;

    if (ownerId && columns.current && columns.longest && columns.lastAttendance) {
      const [myRows] = await db.query(
        `SELECT
           ranked.*
         FROM (
           SELECT
             ${selectClause},
             ss.${columns.owner} AS streak_owner_id,
             ROW_NUMBER() OVER (ORDER BY ${orderClause}) AS rank_position
           FROM sadhu_streaks ss
           ${joinClause}
           WHERE ss.${columns.current} > 0
         ) ranked
         WHERE ranked.streak_owner_id = ?
         LIMIT 1`,
        [ownerId]
      );

      myEntry = myRows[0] || null;
    }

    res.json({
      success: true,
      data: {
        top: topRows.map((row) => ({
          ...row,
          current_streak: Number(row.current_streak || 0),
          longest_streak: Number(row.longest_streak || 0),
          life_points_balance: Number(row.life_points_balance || 0),
        })),
        my_rank: myEntry?.rank_position ?? null,
        my_entry: myEntry
          ? {
              ...myEntry,
              current_streak: Number(myEntry.current_streak || 0),
              longest_streak: Number(myEntry.longest_streak || 0),
              life_points_balance: Number(myEntry.life_points_balance || 0),
            }
          : null,
        total_members: Number(countRows[0]?.total || 0),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil leaderboard streak.',
    });
  }
};

exports.getLifePointSettings = async (_req, res) => {
  try {
    const data = await sadhuStreakService.getSadhuStreakSettings();

    res.json({
      success: true,
      data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil pengaturan Life Point.',
    });
  }
};

exports.updateLifePointSettings = async (req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const payload = {};

    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'life_point_enabled')) {
      payload.lifePointEnabled = toBoolean(req.body?.life_point_enabled);
    }

    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'late_streak_mode')) {
      payload.lateStreakMode = req.body?.late_streak_mode;
    }

    const data = await sadhuStreakService.updateSadhuStreakSettings(payload, connection);
    await connection.commit();
    connection.release();

    res.json({
      success: true,
      message: 'Pengaturan Sadhu Streak berhasil diperbarui.',
      data,
    });
  } catch (error) {
    await connection.rollback();
    connection.release();
    res.status(500).json({
      success: false,
      message: 'Gagal menyimpan pengaturan Life Point.',
    });
  }
};

exports.recalculateStreaks = async (_req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    await sadhuStreakService.ensureSchema(connection);
    await sadhuStreakService.recomputeStreakRowsFromClosedSessions(connection);
    await connection.commit();
    connection.release();

    res.json({
      success: true,
      message: 'Sadhu Streak berhasil disinkronkan ulang.',
    });
  } catch (error) {
    await connection.rollback();
    connection.release();
    res.status(500).json({
      success: false,
      message: 'Gagal menghitung ulang Sadhu Streak.',
    });
  }
};

function toBoolean(value) {
  return value === true || value === 1 || value === '1' || value === 'true';
}
