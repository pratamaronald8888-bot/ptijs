const db = require('../config/database');
const logger = require('../utils/logger');

const POINT_COLUMNS = {
  pointsOwner: 'member_id',
  totalEarned: 'total_earned',
  totalSpent: 'total_spent',
  balance: 'balance',
  pointsDate: 'last_activity_date',
  recordsOwner: 'member_id',
  recordsDate: 'created_at',
  recordType: 'type',
  notes: null,
  awardedBy: 'awarded_by',
  awardSessionId: 'award_session_id',
};
const MAX_PAGE_SIZE = 100;

const normalizePagination = (pageValue, limitValue, defaultLimit = 10) => {
  const page = Number.parseInt(String(pageValue || ''), 10);
  const limit = Number.parseInt(String(limitValue || ''), 10);
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;
  const safeLimit = Number.isInteger(limit) && limit > 0
    ? Math.min(limit, MAX_PAGE_SIZE)
    : defaultLimit;

  return {
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  };
};

const getPointsColumns = async () => POINT_COLUMNS;

const getMemberProfileId = async (userId) => {
  const [rows] = await db.query('SELECT id FROM member_profiles WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0]?.id || null;
};

const resolveOwnerId = async (userId, ownerColumn) => {
  if (ownerColumn === 'user_id') {
    return userId;
  }

  return getMemberProfileId(userId);
};

const mapPointsRow = (row, ownerColumn, ownerId, columns) => ({
  ...row,
  user_id: ownerColumn === 'user_id' ? ownerId : undefined,
  member_id: ownerColumn === 'member_id' ? ownerId : undefined,
  total_earned: row?.[columns.totalEarned] ?? 0,
  total_spent: row?.[columns.totalSpent] ?? 0,
  balance: row?.[columns.balance] ?? 0,
});

const getReasonColumn = async () => 'reason';

const ensureServicePointRequestsTable = async () => true;

const getRequestOwnerId = async (userId) => {
  return getMemberProfileId(userId);
};

const mapRequestRow = (row) => ({
  id: row.id,
  member_id: row.member_id,
  reward_name: row.reward_name,
  requested_points: row.requested_points,
  status: row.status,
  request_notes: row.request_notes,
  admin_notes: row.admin_notes,
  requested_at: row.requested_at,
  resolved_at: row.resolved_at,
  resolved_by: row.resolved_by,
  full_name: row.full_name,
  email: row.email,
});

const insertPointRecord = async ({
  ownerId,
  type,
  points,
  reason,
  actorUserId = null,
  awardSessionId = null,
  executor = db,
}) => {
  const columns = await getPointsColumns();
  const reasonColumn = await getReasonColumn();

  if (columns.recordType) {
    if (reasonColumn) {
      await executor.query(
        `INSERT INTO service_point_records (${columns.recordsOwner}, ${columns.recordType}, points, ${reasonColumn}, created_at)
         VALUES (?, ?, ?, ?, NOW())`,
        [ownerId, type, points, reason]
      );
      return;
    }

    await executor.query(
      `INSERT INTO service_point_records (${columns.recordsOwner}, ${columns.recordType}, points, created_at)
       VALUES (?, ?, ?, NOW())`,
      [ownerId, type, points]
    );
    return;
  }

  const fieldNames = [columns.recordsOwner, 'points', columns.recordsDate];
  const placeholders = ['?', '?', 'CURDATE()'];
  const values = [ownerId, type === 'spend' ? -Math.abs(points) : Math.abs(points)];

  if (columns.awardSessionId) {
    fieldNames.push(columns.awardSessionId);
    placeholders.push('?');
    values.push(awardSessionId);
  }

  if (columns.awardedBy) {
    fieldNames.push(columns.awardedBy);
    placeholders.push('?');
    values.push(actorUserId || ownerId);
  }

  if (columns.notes) {
    fieldNames.push(columns.notes);
    placeholders.push('?');
    values.push(reason);
  } else if (reasonColumn) {
    fieldNames.push(reasonColumn);
    placeholders.push('?');
    values.push(reason);
  }

  fieldNames.push('created_at');
  placeholders.push('NOW()');

  await executor.query(
    `INSERT INTO service_point_records (${fieldNames.join(', ')})
     VALUES (${placeholders.join(', ')})`,
    values
  );
};

const spendPointsForUser = async (userId, costPoints, reason = 'Point claimed', options = {}) => {
  const executor = options.executor || db;
  const columns = await getPointsColumns();
  const ownerId = await resolveOwnerId(userId, columns.pointsOwner);

  if (!ownerId) {
    throw new Error('Member profile not found');
  }

  const [userPoints] = await executor.query(
    `SELECT ${columns.balance} AS balance, ${columns.totalSpent} AS total_spent
     FROM service_points WHERE ${columns.pointsOwner} = ?
     ${executor !== db ? 'FOR UPDATE' : ''}`,
    [ownerId]
  );

  if (userPoints.length === 0 || userPoints[0].balance < costPoints) {
    throw new Error('Insufficient points');
  }

  const newBalance = userPoints[0].balance - costPoints;
  const newTotalSpent = (userPoints[0].total_spent || 0) + costPoints;

  await executor.query(
    `UPDATE service_points
     SET ${columns.totalSpent} = ?, ${columns.balance} = ?
     WHERE ${columns.pointsOwner} = ?`,
    [newTotalSpent, newBalance, ownerId]
  );

  await insertPointRecord({
    ownerId,
    type: 'spend',
    points: costPoints,
    reason,
    actorUserId: options.actorUserId || userId,
    awardSessionId: options.awardSessionId || null,
    executor,
  });

  return {
    ownerId,
    balance: newBalance,
    pointsSpent: costPoints,
  };
};

// Get member's service points
exports.getPoints = async (req, res) => {
  try {
    const userId = req.user.id;
    const columns = await getPointsColumns();
    const ownerId = await resolveOwnerId(userId, columns.pointsOwner);

    if (!ownerId) {
      return res.json({
        success: true,
        data: {
          user_id: userId,
          total_earned: 0,
          total_spent: 0,
          balance: 0,
        },
      });
    }

    const [rows] = await db.query(`SELECT * FROM service_points WHERE ${columns.pointsOwner} = ?`, [ownerId]);

    if (rows.length === 0) {
      return res.json({
        success: true,
        data: {
          user_id: userId,
          member_id: columns.pointsOwner === 'member_id' ? ownerId : undefined,
          total_earned: 0,
          total_spent: 0,
          balance: 0,
        },
      });
    }

    res.json({
      success: true,
      data: mapPointsRow(rows[0], columns.pointsOwner, ownerId, columns),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil service point.',
    });
  }
};

// Earn points (called internally from various controllers)
exports.earnPoints = async (userId, points, reason = 'activity', options = {}) => {
  try {
    const executor = options.executor || db;
    const columns = await getPointsColumns();
    const ownerId = await resolveOwnerId(userId, columns.pointsOwner);

    if (!ownerId) {
      throw new Error('Member profile not found');
    }

    const [current] = await executor.query(
      `SELECT ${columns.totalEarned} AS total_earned, ${columns.balance} AS balance, ${columns.totalSpent} AS total_spent
       FROM service_points WHERE ${columns.pointsOwner} = ?
       ${executor !== db ? 'FOR UPDATE' : ''}`,
      [ownerId]
    );

    const totalEarned = (current[0]?.total_earned || 0) + points;
    const balance = (current[0]?.balance || 0) + points;
    const totalSpent = current[0]?.total_spent || 0;

    if (current.length === 0) {
      await executor.query(
        `INSERT INTO service_points (${columns.pointsOwner}, ${columns.totalEarned}, ${columns.totalSpent}, ${columns.balance}, created_at)
         VALUES (?, ?, ?, ?, NOW())`,
        [ownerId, totalEarned, totalSpent, balance]
      );
    } else {
      await executor.query(
        `UPDATE service_points
         SET ${columns.totalEarned} = ?, ${columns.balance} = ?
         WHERE ${columns.pointsOwner} = ?`,
        [totalEarned, balance, ownerId]
      );
    }

    await insertPointRecord({
      ownerId,
      type: 'earn',
      points,
      reason,
      actorUserId: options.actorUserId || userId,
      awardSessionId: options.awardSessionId || null,
      executor,
    });

    return { success: true, balance };
  } catch (error) {
    logger.error('Error earning points', error, { user_id: userId, points });
    return { success: false, error: 'Gagal menambahkan service point.' };
  }
};

// Claim reward (spend points)
exports.claimReward = async (req, res) => {
  try {
    const userId = req.user.id;
    const { rewardId, cost_points } = req.body;

    if (!rewardId || !cost_points) {
      return res.status(400).json({
        success: false,
        message: 'rewardId dan cost_points wajib diisi.',
      });
    }

    const result = await spendPointsForUser(userId, cost_points, `Claimed reward #${rewardId}`);

    res.json({
      success: true,
      message: 'Reward berhasil diklaim.',
      data: {
        reward_id: rewardId,
        points_spent: cost_points,
        balance: result.balance,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengklaim reward.',
    });
  }
};

exports.adminClaimReward = async (req, res) => {
  try {
    const { user_id, reward_name, cost_points } = req.body;

    if (!user_id || !cost_points) {
      return res.status(400).json({
        success: false,
        message: 'user_id dan cost_points wajib diisi.',
      });
    }

    const normalizedCost = Number(cost_points);

    if (!Number.isInteger(normalizedCost) || normalizedCost <= 0) {
      return res.status(400).json({
        success: false,
        message: 'cost_points harus berupa bilangan bulat positif.',
      });
    }

    const [users] = await db.query(
      'SELECT id, full_name FROM users WHERE id = ? AND role = "member" LIMIT 1',
      [user_id]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Member tidak ditemukan.',
      });
    }

    const rewardName = String(reward_name || 'Lunch Reward').trim() || 'Lunch Reward';
    const result = await spendPointsForUser(user_id, normalizedCost, `Admin claim: ${rewardName}`);

    res.json({
      success: true,
      message: 'Reward berhasil dipotong.',
      data: {
        user_id: Number(user_id),
        reward_name: rewardName,
        points_spent: normalizedCost,
        balance: result.balance,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal memotong reward.',
    });
  }
};

exports.requestRewardClaim = async (req, res) => {
  try {
    await ensureServicePointRequestsTable();

    const userId = req.user.id;
    const { reward_name, cost_points, request_notes } = req.body;
    const normalizedCost = Number(cost_points || 4);
    const rewardName = String(reward_name || 'Lunch Reward').trim() || 'Lunch Reward';
    const memberId = await getRequestOwnerId(userId);

    if (!memberId) {
      return res.status(400).json({
        success: false,
        message: 'Profil member tidak ditemukan.',
      });
    }

    if (!Number.isInteger(normalizedCost) || normalizedCost <= 0) {
      return res.status(400).json({
        success: false,
        message: 'cost_points harus berupa bilangan bulat positif.',
      });
    }

    const columns = await getPointsColumns();
    const ownerId = await resolveOwnerId(userId, columns.pointsOwner);
    const [userPoints] = await db.query(
      `SELECT ${columns.balance} AS balance FROM service_points WHERE ${columns.pointsOwner} = ?`,
      [ownerId]
    );

    if (userPoints.length === 0 || userPoints[0].balance < normalizedCost) {
      return res.status(400).json({
        success: false,
        message: 'Point tidak mencukupi.',
      });
    }

    const [existing] = await db.query(
      `SELECT id FROM service_point_requests
       WHERE member_id = ? AND reward_name = ? AND requested_points = ? AND status = 'pending'
       LIMIT 1`,
      [memberId, rewardName, normalizedCost]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Kamu sudah memiliki request pending untuk reward ini.',
      });
    }

    const [result] = await db.query(
      `INSERT INTO service_point_requests (member_id, reward_name, requested_points, status, request_notes)
       VALUES (?, ?, ?, 'pending', ?)`,
      [memberId, rewardName, normalizedCost, request_notes || null]
    );

    res.status(201).json({
      success: true,
      message: 'Request klaim reward berhasil dikirim.',
      data: {
        request: {
          id: result.insertId,
          member_id: memberId,
          reward_name: rewardName,
          requested_points: normalizedCost,
          status: 'pending',
          request_notes: request_notes || null,
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal membuat request reward.',
    });
  }
};

exports.getMyRewardRequests = async (req, res) => {
  try {
    await ensureServicePointRequestsTable();
    const memberId = await getRequestOwnerId(req.user.id);

    if (!memberId) {
      return res.json({
        success: true,
        data: [],
      });
    }

    const [rows] = await db.query(
      `SELECT *
       FROM service_point_requests
       WHERE member_id = ?
       ORDER BY requested_at DESC`,
      [memberId]
    );

    res.json({
      success: true,
      data: rows.map(mapRequestRow),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil daftar request.',
    });
  }
};

exports.getAllRewardRequests = async (req, res) => {
  try {
    await ensureServicePointRequestsTable();

    const [rows] = await db.query(
      `SELECT
         r.*,
         u.full_name,
         u.email
       FROM service_point_requests r
       JOIN member_profiles mp ON r.member_id = mp.id
       JOIN users u ON mp.user_id = u.id
       ORDER BY
         CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END,
         r.requested_at DESC`
    );

    res.json({
      success: true,
      data: rows.map(mapRequestRow),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil daftar request admin.',
    });
  }
};

exports.approveRewardRequest = async (req, res) => {
  try {
    await ensureServicePointRequestsTable();
    const { request_id } = req.params;
    const { admin_notes } = req.body || {};

    const [requests] = await db.query(
      `SELECT r.*, mp.user_id
       FROM service_point_requests r
       JOIN member_profiles mp ON r.member_id = mp.id
       WHERE r.id = ? LIMIT 1`,
      [request_id]
    );

    if (requests.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Request tidak ditemukan.',
      });
    }

    const request = requests[0];

    if (request.status !== 'pending') {
      return res.status(409).json({
        success: false,
        message: 'Hanya request pending yang bisa disetujui.',
      });
    }

    const result = await spendPointsForUser(
      request.user_id,
      request.requested_points,
      `Approved request: ${request.reward_name}`
    );

    await db.query(
      `UPDATE service_point_requests
       SET status = 'approved', admin_notes = ?, resolved_at = NOW(), resolved_by = ?
       WHERE id = ?`,
      [admin_notes || null, req.user.id, request_id]
    );

    res.json({
      success: true,
      message: 'Request berhasil disetujui.',
      data: {
        request_id: Number(request_id),
        balance: result.balance,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal menyetujui request.',
    });
  }
};

exports.rejectRewardRequest = async (req, res) => {
  try {
    await ensureServicePointRequestsTable();
    const { request_id } = req.params;
    const { admin_notes } = req.body || {};

    const [requests] = await db.query(
      'SELECT id, status FROM service_point_requests WHERE id = ? LIMIT 1',
      [request_id]
    );

    if (requests.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Request tidak ditemukan.',
      });
    }

    if (requests[0].status !== 'pending') {
      return res.status(409).json({
        success: false,
        message: 'Hanya request pending yang bisa ditolak.',
      });
    }

    await db.query(
      `UPDATE service_point_requests
       SET status = 'rejected', admin_notes = ?, resolved_at = NOW(), resolved_by = ?
       WHERE id = ?`,
      [admin_notes || null, req.user.id, request_id]
    );

    res.json({
      success: true,
      message: 'Request berhasil ditolak.',
      data: {
        request_id: Number(request_id),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal menolak request.',
    });
  }
};

// Get reward catalog (public)
exports.getRewardCatalog = async (req, res) => {
  try {
    const rewards = [
      { id: 1, name: 'Lunch Reward', cost_points: 4, description: 'Tukar 4 point mimpin untuk 1 jatah konsumsi.' },
    ];

    res.json({
      success: true,
      data: rewards,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil katalog reward.',
    });
  }
};

// Get service points history (transactions)
exports.getPointsHistory = async (req, res) => {
  try {
    const userId = req.user.id;
    const { page, limit, offset } = normalizePagination(req.query.page, req.query.limit, 10);
    const columns = await getPointsColumns();
    const ownerId = await resolveOwnerId(userId, columns.recordsOwner);

    if (!ownerId) {
      return res.json({
        success: true,
        data: [],
        pagination: {
          total: 0,
          page,
          limit,
        },
      });
    }

    const reasonColumn = await getReasonColumn();
    const typeSelect = columns.recordType
      ? `${columns.recordType} AS type`
      : `CASE WHEN points >= 0 THEN 'earn' ELSE 'spend' END AS type`;
    const pointsSelect = columns.recordType
      ? 'points'
      : 'ABS(points) AS points';
    const reasonSelect = reasonColumn
      ? `${reasonColumn} AS reason`
      : columns.notes
        ? `${columns.notes} AS reason`
        : `'' AS reason`;

    const [rows] = await db.query(
      `SELECT
         id,
         ${columns.recordsDate} AS created_at,
         ${typeSelect},
         ${pointsSelect},
         ${reasonSelect}
       FROM service_point_records
       WHERE ${columns.recordsOwner} = ?
       ORDER BY ${columns.recordsDate} DESC, created_at DESC
       LIMIT ? OFFSET ?`,
      [ownerId, limit, offset]
    );

    const [count] = await db.query(
      `SELECT COUNT(*) as total FROM service_point_records WHERE ${columns.recordsOwner} = ?`,
      [ownerId]
    );

    res.json({
      success: true,
      data: rows,
      pagination: {
        total: count[0].total,
        page,
        limit,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil riwayat service point.',
    });
  }
};

// Get all members' service points (admin only)
exports.getAllPoints = async (req, res) => {
  try {
    const { page, limit, offset } = normalizePagination(req.query.page, req.query.limit, 10);
    const columns = await getPointsColumns();

    const joinClause =
      columns.pointsOwner === 'member_id'
        ? 'JOIN member_profiles mp ON sp.member_id = mp.id JOIN users u ON mp.user_id = u.id'
        : 'JOIN users u ON sp.user_id = u.id';

    const ownerSelect =
      columns.pointsOwner === 'member_id'
        ? 'u.id AS user_id, mp.id AS member_profile_id'
        : 'u.id AS user_id, NULL AS member_profile_id';

    const [rows] = await db.query(
      `SELECT
         sp.*,
         u.email,
         u.full_name,
         ${ownerSelect},
         sp.${columns.totalEarned} AS total_earned,
         sp.${columns.totalSpent} AS total_spent,
         sp.${columns.balance} AS balance,
         sp.${columns.pointsDate} AS last_activity_date
       FROM service_points sp
       ${joinClause}
       ORDER BY sp.${columns.balance} DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    const [count] = await db.query('SELECT COUNT(*) as total FROM service_points');

    res.json({
      success: true,
      data: rows,
      pagination: {
        total: count[0].total,
        page,
        limit,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil semua service point.',
    });
  }
};

// Get leaderboard - top earners
exports.getTopEarners = async (req, res) => {
  try {
    const limit = req.query.limit || 10;
    const columns = await getPointsColumns();

    const joinClause =
      columns.pointsOwner === 'member_id'
        ? 'JOIN member_profiles mp ON sp.member_id = mp.id JOIN users u ON mp.user_id = u.id'
        : 'JOIN users u ON sp.user_id = u.id';

    const [rows] = await db.query(
      `SELECT u.id, u.email, u.full_name, sp.${columns.totalEarned} AS total_earned, sp.${columns.balance} AS balance
       FROM service_points sp
       ${joinClause}
       ORDER BY sp.${columns.totalEarned} DESC
       LIMIT ?`,
      [parseInt(limit, 10)]
    );

    res.json({
      success: true,
      data: rows,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil leaderboard service point.',
    });
  }
};
