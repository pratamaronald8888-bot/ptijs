const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const logger = require('../utils/logger');
const { notifyActiveAdmins } = require('../services/notificationService');

const uploadsRoot = path.join(__dirname, '../../public');
const MAX_REQUEST_NOTE_LENGTH = 1000;
const MAX_SUBMISSION_NOTE_LENGTH = 2000;
const MAX_ADMIN_NOTE_LENGTH = 1500;
const MAX_AMOUNT = 999999999999.99;
const DONOR_SUBMISSION_COLUMNS = {
  submissionThreadId: 'submission_thread_id',
  appealParentSubmissionId: 'appeal_parent_submission_id',
};
const DEFAULT_RECENT_SUBMISSIONS_LIMIT = 20;
const DEFAULT_PAGINATED_LIMIT = 25;
const MAX_PAGINATED_LIMIT = 100;

const removeUploadedFile = (filePath) => {
  if (!filePath) return;
  let normalizedPath = filePath;
  if (filePath.startsWith('/')) {
    normalizedPath = path.join(uploadsRoot, filePath.replace(/^\/+/, ''));
  } else if (!path.isAbsolute(filePath)) {
    normalizedPath = path.join(__dirname, '../..', filePath);
  }
  if (fs.existsSync(normalizedPath)) {
    fs.unlinkSync(normalizedPath);
  }
};

const respondServerError = (res, message, _error) =>
  res.status(500).json({
    success: false,
    message,
  });

const ensureAuthenticatedUserId = (req) => {
  const userId = Number.parseInt(req.user?.id, 10);
  return Number.isInteger(userId) && userId > 0 ? userId : null;
};

const parseIdParam = (value) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const normalizeOptionalText = (value, maxLength, label) => {
  if (value === null || typeof value === 'undefined' || value === '') return null;
  if (typeof value !== 'string') {
    return { error: `${label} harus berupa teks.` };
  }

  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) {
    return { error: `${label} terlalu panjang. Maksimal ${maxLength} karakter.` };
  }

  return { value: trimmed };
};

const parsePositiveAmount = (value) => {
  const amount = Number.parseFloat(value);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: 'Jumlah donasi harus berupa angka positif yang valid.' };
  }
  if (amount > MAX_AMOUNT) {
    return { error: 'Jumlah donasi melebihi batas maksimum yang diizinkan.' };
  }
  return { value: Number(amount.toFixed(2)) };
};

const formatMySqlDateTime = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
};

const parsePaymentDate = (value) => {
  if (typeof value !== 'string' || !value.trim()) {
    return { error: 'Tanggal pembayaran wajib diisi.' };
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { error: 'Tanggal pembayaran tidak valid.' };
  }

  return { value: formatMySqlDateTime(date) };
};

const parseBool = (value, fallback = false) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
    if (['0', 'false', 'no', 'off', ''].includes(normalized)) return false;
  }
  return fallback;
};

const parseNullableInt = (value) => {
  if (value === '' || value === null || typeof value === 'undefined') return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? null : parsed;
};

const normalizePagination = (pageValue, limitValue, defaultLimit = DEFAULT_PAGINATED_LIMIT) => {
  const page = Number.parseInt(String(pageValue || ''), 10);
  const limit = Number.parseInt(String(limitValue || ''), 10);
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;
  const safeLimit = Number.isInteger(limit) && limit > 0
    ? Math.min(limit, MAX_PAGINATED_LIMIT)
    : defaultLimit;

  return {
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  };
};

const normalizeTimeValue = (value) => {
  if (!value) return null;
  const raw = String(value).trim();
  const match = raw.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  return `${match[1]}:${match[2]}:${match[3] || '00'}`;
};

const buildWhatsappLink = (phone) => {
  if (!phone) return null;
  const digits = String(phone).replace(/[^\d]/g, '');
  if (!digits) return null;
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
};

const annotateSubmissionHierarchy = (rows) => {
  const ordered = [...rows].sort((left, right) => {
    const leftTime = parseSafeDate(left.created_at || left.payment_date)?.getTime() || 0;
    const rightTime = parseSafeDate(right.created_at || right.payment_date)?.getTime() || 0;
    if (leftTime !== rightTime) {
      return leftTime - rightTime;
    }
    return Number(left.id || 0) - Number(right.id || 0);
  });

  const perUserDonationCounter = new Map();
  const threadVersionCounter = new Map();
  const threadAppealCounter = new Map();
  const threadMeta = new Map();
  const byId = new Map();

  ordered.forEach((row) => {
    const userId = Number(row.user_id || 0);
    const submissionId = Number(row.id || 0);
    const threadId = Number(row.submission_thread_id || submissionId || 0);
    const isAppeal = Number(row.appeal_parent_submission_id || 0) > 0;

    if (!threadMeta.has(threadId)) {
      const nextDonationNumber = (perUserDonationCounter.get(userId) || 0) + 1;
      perUserDonationCounter.set(userId, nextDonationNumber);
      threadMeta.set(threadId, {
        donation_number: nextDonationNumber,
        submission_count: 0,
      });
    }

    const nextVersionNumber = (threadVersionCounter.get(threadId) || 0) + 1;
    threadVersionCounter.set(threadId, nextVersionNumber);

    const nextAppealNumber = isAppeal ? (threadAppealCounter.get(threadId) || 0) + 1 : null;
    if (isAppeal) {
      threadAppealCounter.set(threadId, nextAppealNumber);
    }

    const currentThreadMeta = threadMeta.get(threadId);
    currentThreadMeta.submission_count += 1;

    byId.set(Number(row.id), {
      submission_thread_id: threadId,
      submission_number: nextVersionNumber,
      donation_number: currentThreadMeta.donation_number,
      appeal_number: nextAppealNumber,
      is_appeal: isAppeal,
    });
  });

  return rows.map((row) => ({
    ...row,
    submission_thread_id: byId.get(Number(row.id))?.submission_thread_id || Number(row.submission_thread_id || row.id || 0),
    submission_number: byId.get(Number(row.id))?.submission_number || 1,
    submission_count: threadMeta.get(Number(row.submission_thread_id || row.id || 0))?.submission_count || 1,
    donation_number: byId.get(Number(row.id))?.donation_number || 1,
    appeal_number: byId.get(Number(row.id))?.appeal_number || null,
    is_appeal: Boolean(byId.get(Number(row.id))?.is_appeal),
  }));
};

const getRangeStartDate = (rangeKey) => {
  const now = new Date();
  const mapping = {
    '30d': 30,
    '90d': 90,
    '180d': 180,
    '365d': 365,
  };

  if (!mapping[rangeKey]) {
    return null;
  }

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (mapping[rangeKey] - 1));
  return start;
};

const formatDateOnly = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatMonthKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

const formatMonthLabel = (monthKey) => {
  const [year, month] = monthKey.split('-');
  const date = new Date(Number(year), Number(month) - 1, 1);
  return new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit' }).format(date);
};

const parseSafeDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const resolveProofAbsolutePath = (proofImage) => {
  if (!proofImage) return null;

  if (proofImage.startsWith('/uploads/donation-proofs/')) {
    return path.join(uploadsRoot, proofImage.replace(/^\/+/, ''));
  }

  if (proofImage.startsWith('/private/donation-proofs/')) {
    return path.join(__dirname, '../..', proofImage.replace(/^\/+/, ''));
  }

  if (proofImage.startsWith('private/donation-proofs/')) {
    return path.join(__dirname, '../..', proofImage);
  }

  return path.join(__dirname, '../../private/donation-proofs', path.basename(proofImage));
};

const logDonorAudit = async (connection, payload) => {
  await connection.query(
    `INSERT INTO donor_audit_logs (
       actor_user_id, target_user_id, entity_type, entity_id, action, from_status, to_status, note, metadata, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    [
      payload.actor_user_id,
      payload.target_user_id,
      payload.entity_type,
      payload.entity_id,
      payload.action,
      payload.from_status || null,
      payload.to_status || null,
      payload.note || null,
      payload.metadata ? JSON.stringify(payload.metadata) : null,
    ]
  );
};

const getUserRecord = async (userId) => {
  const [rows] = await db.query(
    'SELECT id, email, full_name, phone, role, status, is_donor FROM users WHERE id = ? LIMIT 1',
    [userId]
  );
  return rows[0] || null;
};

const getPendingRequest = async (userId) => {
  const [rows] = await db.query(
    `SELECT id, user_id, request_type, status, requester_note, admin_note, created_at, updated_at
     FROM donor_status_requests
     WHERE user_id = ? AND status = 'pending'
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
};

const getDonationById = async (connection, donationId, userId) => {
  if (!donationId) {
    return null;
  }

  const [rows] = await connection.query(
    `SELECT id, user_id, amount, donation_date
     FROM donations
     WHERE id = ? AND user_id = ?
     LIMIT 1`,
    [donationId, userId]
  );

  return rows[0] || null;
};

const ensureDonorTables = async () => true;

exports.getMyDonorOverview = async (req, res) => {
  try {
    await ensureDonorTables();

    const userId = ensureAuthenticatedUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Pengguna belum terautentikasi.' });
    }

    const user = await getUserRecord(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const pendingRequest = await getPendingRequest(userId);
    const [latestRequestRows] = await db.query(
      `SELECT id, user_id, request_type, status, requester_note, admin_note, resolved_at, created_at, updated_at
       FROM donor_status_requests
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId]
    );

    const [reminderRows] = await db.query(
      `SELECT reminder_enabled, reminder_type, day_of_month, month_of_year, reminder_time
       FROM donor_reminder_settings
       WHERE user_id = ?
       LIMIT 1`,
      [userId]
    );

    const [submissionRows] = await db.query(
      `SELECT id, submission_thread_id, appeal_parent_submission_id, amount, payment_date, proof_image, note, status, admin_note, reviewed_at, created_at, linked_donation_id
       FROM donor_donation_submissions
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
      [userId, DEFAULT_RECENT_SUBMISSIONS_LIMIT]
    );

    const [submissionCountRows] = await db.query(
      `SELECT COUNT(*) AS total
       FROM donor_donation_submissions
       WHERE user_id = ?`,
      [userId]
    );

    return res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          full_name: user.full_name,
          phone: user.phone,
          is_donor: Boolean(user.is_donor),
        },
        pending_request: pendingRequest,
        latest_request: latestRequestRows[0] || null,
        reminder_settings: reminderRows[0]
          ? { ...reminderRows[0], reminder_enabled: Boolean(reminderRows[0].reminder_enabled) }
          : null,
        recent_submissions: annotateSubmissionHierarchy(
          submissionRows.map((row) => ({ ...row, user_id: userId }))
        ),
        submission_history_count: Number(submissionCountRows[0]?.total || 0),
      },
    });
  } catch (error) {
    return respondServerError(res, 'Gagal mengambil ringkasan donatur.', error);
  }
};

exports.createDonorStatusRequest = async (req, res) => {
  const connection = await db.getConnection();
  try {
    await ensureDonorTables();

    const userId = ensureAuthenticatedUserId(req);
    if (!userId) {
      connection.release();
      return res.status(401).json({ success: false, message: 'Pengguna belum terautentikasi.' });
    }

    const requestType = typeof req.body.request_type === 'string' ? req.body.request_type.trim() : '';
    if (!['become_donor', 'stop_donor'].includes(requestType)) {
      connection.release();
      return res.status(400).json({ success: false, message: 'Tipe pengajuan donatur tidak valid.' });
    }

    const requesterNoteResult = normalizeOptionalText(
      req.body.requester_note,
      MAX_REQUEST_NOTE_LENGTH,
      'Requester note'
    );
    if (requesterNoteResult?.error) {
      connection.release();
      return res.status(400).json({ success: false, message: requesterNoteResult.error });
    }

    await connection.beginTransaction();

    const [userRows] = await connection.query(
      'SELECT id, status, is_donor FROM users WHERE id = ? LIMIT 1 FOR UPDATE',
      [userId]
    );
    const user = userRows[0];
    if (!user) {
      await connection.rollback();
      connection.release();
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    if (user.status && user.status !== 'active') {
      await connection.rollback();
      connection.release();
      return res.status(403).json({ success: false, message: 'Only active users can create donor requests.' });
    }

    if (requestType === 'become_donor' && Boolean(user.is_donor)) {
      await connection.rollback();
      connection.release();
      return res.status(400).json({ success: false, message: 'User is already an active donor.' });
    }

    if (requestType === 'stop_donor' && !Boolean(user.is_donor)) {
      await connection.rollback();
      connection.release();
      return res.status(400).json({ success: false, message: 'User is not an active donor yet.' });
    }

    const [pendingRows] = await connection.query(
      `SELECT id, request_type, status
       FROM donor_status_requests
       WHERE user_id = ? AND status = 'pending'
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [userId]
    );
    const pendingRequest = pendingRows[0] || null;
    if (pendingRequest) {
      await connection.rollback();
      connection.release();
      return res.status(409).json({ success: false, message: 'Sudah ada pengajuan donatur yang masih menunggu.' });
    }

    const [result] = await connection.query(
      `INSERT INTO donor_status_requests (user_id, request_type, status, requester_note, created_at, updated_at)
       VALUES (?, ?, 'pending', ?, NOW(), NOW())`,
      [userId, requestType, requesterNoteResult?.value || null]
    );

    await connection.commit();

    try {
      const requestLabel = requestType === 'stop_donor' ? 'berhenti jadi donatur' : 'menjadi donatur';
      await notifyActiveAdmins({
        type: 'admin_donor_request',
        title: 'Pengajuan Donatur Baru',
        message: `${user.full_name || user.email || 'Seorang member'} mengajukan ${requestLabel}.`,
        metadata: {
          request_id: Number(result.insertId),
          request_type: requestType,
          user_id: userId,
          full_name: user.full_name || null,
          route_hint: '/dashboard/donors',
        },
        occurrenceKeyPrefix: `donor-request:${result.insertId}`,
      });
    } catch (notificationError) {
      logger.error('Notify admin donor request error', notificationError, {
        request_id: result.insertId,
        user_id: userId,
      });
    }

    const [rows] = await db.query(
      `SELECT id, user_id, request_type, status, requester_note, admin_note, created_at, updated_at
       FROM donor_status_requests
       WHERE id = ?
       LIMIT 1`,
      [result.insertId]
    );

    connection.release();
    return res.status(201).json({
      success: true,
      data: {
        ...(rows[0] || null),
        user_id: userId,
        submission_number: 1,
        submission_count: 1,
      },
    });
  } catch (error) {
    await connection.rollback();
    connection.release();
    return respondServerError(res, 'Gagal membuat pengajuan donatur.', error);
  }
};

exports.submitDonationProof = async (req, res) => {
  try {
    await ensureDonorTables();

    const userId = ensureAuthenticatedUserId(req);
    if (!userId) {
      if (req.file) removeUploadedFile(req.file.path);
      return res.status(401).json({ success: false, message: 'Pengguna belum terautentikasi.' });
    }

    const amountResult = parsePositiveAmount(req.body.amount);
    if (amountResult.error) {
      if (req.file) removeUploadedFile(req.file.path);
      return res.status(400).json({ success: false, message: amountResult.error });
    }

    const paymentDateResult = parsePaymentDate(req.body.payment_date);
    if (paymentDateResult.error) {
      if (req.file) removeUploadedFile(req.file.path);
      return res.status(400).json({ success: false, message: paymentDateResult.error });
    }

    const noteResult = normalizeOptionalText(req.body.note, MAX_SUBMISSION_NOTE_LENGTH, 'Donation note');
    if (noteResult?.error) {
      if (req.file) removeUploadedFile(req.file.path);
      return res.status(400).json({ success: false, message: noteResult.error });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Gambar bukti transfer wajib diunggah.' });
    }

    const rawAppealParentSubmissionId = req.body.appeal_parent_submission_id;
    let appealParentSubmissionId = null;
    let submissionThreadId = null;
    if (rawAppealParentSubmissionId !== null && typeof rawAppealParentSubmissionId !== 'undefined' && rawAppealParentSubmissionId !== '') {
      appealParentSubmissionId = parseIdParam(rawAppealParentSubmissionId);
      if (!appealParentSubmissionId) {
        if (req.file) removeUploadedFile(req.file.path);
        return res.status(400).json({ success: false, message: 'ID pengajuan banding tidak valid.' });
      }

      const [parentRows] = await db.query(
        `SELECT id, user_id, submission_thread_id
         FROM donor_donation_submissions
         WHERE id = ? AND user_id = ?
         LIMIT 1`,
        [appealParentSubmissionId, userId]
      );
      const parentSubmission = parentRows[0];
      if (!parentSubmission) {
        if (req.file) removeUploadedFile(req.file.path);
        return res.status(404).json({ success: false, message: 'Pengajuan yang ingin dibantah tidak ditemukan.' });
      }

      submissionThreadId = Number(parentSubmission.submission_thread_id || parentSubmission.id);
    }

    const proofImage = `private/donation-proofs/${req.file.filename}`;

    const [result] = await db.query(
      `INSERT INTO donor_donation_submissions (
         user_id, submission_thread_id, appeal_parent_submission_id, amount, payment_date, proof_image, note, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'waiting_verification', NOW(), NOW())`,
      [
        userId,
        submissionThreadId,
        appealParentSubmissionId,
        amountResult.value,
        paymentDateResult.value,
        proofImage,
        noteResult?.value || null,
      ]
    );

    if (!submissionThreadId) {
      submissionThreadId = result.insertId;
      await db.query(
        `UPDATE donor_donation_submissions
         SET submission_thread_id = ?, updated_at = NOW()
         WHERE id = ?`,
        [submissionThreadId, result.insertId]
      );
    }

    const [rows] = await db.query(
      `SELECT id, user_id, submission_thread_id, appeal_parent_submission_id, amount, payment_date, proof_image, note, status, admin_note, reviewed_at, created_at, linked_donation_id
       FROM donor_donation_submissions
       WHERE id = ?
       LIMIT 1`,
      [result.insertId]
    );

    try {
      const [userRows] = await db.query(
        'SELECT full_name, email FROM users WHERE id = ? LIMIT 1',
        [userId]
      );
      const submitter = userRows[0] || {};
      const isAppeal = Boolean(appealParentSubmissionId);
      await notifyActiveAdmins({
        type: isAppeal ? 'admin_donation_appeal' : 'admin_donation_submission',
        title: isAppeal ? 'Banding Donasi Baru' : 'Bukti Donasi Baru',
        message: isAppeal
          ? `${submitter.full_name || submitter.email || 'Seorang donor'} mengajukan banding bukti transfer.`
          : `${submitter.full_name || submitter.email || 'Seorang donor'} mengirim bukti transfer baru.`,
        metadata: {
          submission_id: Number(result.insertId),
          submission_thread_id: Number(submissionThreadId || result.insertId),
          appeal_parent_submission_id: appealParentSubmissionId || null,
          user_id: userId,
          full_name: submitter.full_name || null,
          amount: amountResult.value,
          route_hint: '/dashboard/donors',
        },
        occurrenceKeyPrefix: `${isAppeal ? 'donation-appeal' : 'donation-submission'}:${result.insertId}`,
      });
    } catch (notificationError) {
      logger.error('Notify admin donation submission error', notificationError, {
        submission_id: result.insertId,
        user_id: userId,
      });
    }

    return res.status(201).json({
      success: true,
      data: annotateSubmissionHierarchy(rows)[0] || null,
    });
  } catch (error) {
    if (req.file) removeUploadedFile(req.file.path);
    return respondServerError(res, 'Gagal mengirim bukti donasi.', error);
  }
};

exports.streamMyDonationProof = async (req, res) => {
  try {
    await ensureDonorTables();

    const userId = ensureAuthenticatedUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Pengguna belum terautentikasi.' });
    }

    const submissionId = parseIdParam(req.params.id);
    if (!submissionId) {
      return res.status(400).json({ success: false, message: 'ID pengajuan donasi tidak valid.' });
    }

    const [rows] = await db.query(
      `SELECT id, user_id, proof_image
       FROM donor_donation_submissions
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [submissionId, userId]
    );
    const submission = rows[0];
    if (!submission) {
      return res.status(404).json({ success: false, message: 'Bukti donasi tidak ditemukan.' });
    }

    const absolutePath = resolveProofAbsolutePath(submission.proof_image);
    if (!absolutePath || !fs.existsSync(absolutePath)) {
      return res.status(404).json({ success: false, message: 'File bukti donasi tidak ditemukan.' });
    }

    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    return res.sendFile(absolutePath);
  } catch (error) {
    return respondServerError(res, 'Gagal memuat bukti donasi.', error);
  }
};

exports.getMyDonationSubmissions = async (req, res) => {
  try {
    await ensureDonorTables();

    const userId = ensureAuthenticatedUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Pengguna belum terautentikasi.' });
    }

    const { page, limit, offset } = normalizePagination(req.query.page, req.query.limit, 25);

    const [rows] = await db.query(
      `SELECT id, submission_thread_id, appeal_parent_submission_id, amount, payment_date, proof_image, note, status, admin_note, reviewed_at, created_at
       FROM donor_donation_submissions
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [userId, limit, offset]
    );

    const [countRows] = await db.query(
      `SELECT COUNT(*) AS total
       FROM donor_donation_submissions
       WHERE user_id = ?`,
      [userId]
    );

    return res.json({
      success: true,
      data: annotateSubmissionHierarchy(rows.map((row) => ({ ...row, user_id: userId }))),
      pagination: {
        total: Number(countRows[0]?.total || 0),
        page,
        limit,
      },
    });
  } catch (error) {
    return respondServerError(res, 'Gagal mengambil riwayat pengajuan donasi.', error);
  }
};

exports.updateMyReminderSettings = async (req, res) => {
  try {
    await ensureDonorTables();

    const userId = ensureAuthenticatedUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Pengguna belum terautentikasi.' });
    }

    const reminderEnabled = parseBool(req.body.reminder_enabled, false);
    const reminderType = req.body.reminder_type === 'yearly' ? 'yearly' : 'monthly';
    const dayOfMonth = parseNullableInt(req.body.day_of_month);
    const monthOfYear = reminderType === 'yearly' ? parseNullableInt(req.body.month_of_year) : null;
    const reminderTime = normalizeTimeValue(req.body.reminder_time);

    if (reminderEnabled && (!dayOfMonth || dayOfMonth < 1 || dayOfMonth > 31)) {
      return res.status(400).json({ success: false, message: 'Tanggal pengingat bulanan tidak valid.' });
    }

    if (reminderEnabled && reminderType === 'yearly' && (!monthOfYear || monthOfYear < 1 || monthOfYear > 12)) {
      return res.status(400).json({ success: false, message: 'Bulan pengingat tahunan tidak valid.' });
    }

    if (req.body.reminder_time && !reminderTime) {
      return res.status(400).json({ success: false, message: 'Jam pengingat tidak valid.' });
    }

    await db.query(
      `INSERT INTO donor_reminder_settings (
         user_id, reminder_enabled, reminder_type, day_of_month, month_of_year, reminder_time, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE
         reminder_enabled = VALUES(reminder_enabled),
         reminder_type = VALUES(reminder_type),
         day_of_month = VALUES(day_of_month),
         month_of_year = VALUES(month_of_year),
         reminder_time = VALUES(reminder_time),
         updated_at = NOW()`,
      [
        userId,
        reminderEnabled ? 1 : 0,
        reminderType,
        reminderEnabled ? dayOfMonth : null,
        reminderEnabled && reminderType === 'yearly' ? monthOfYear : null,
        reminderEnabled ? reminderTime : null,
      ]
    );

    const [rows] = await db.query(
      `SELECT reminder_enabled, reminder_type, day_of_month, month_of_year, reminder_time
       FROM donor_reminder_settings
       WHERE user_id = ?
       LIMIT 1`,
      [userId]
    );

    return res.json({
      success: true,
      data: rows[0] ? { ...rows[0], reminder_enabled: Boolean(rows[0].reminder_enabled) } : null,
    });
  } catch (error) {
    return respondServerError(res, 'Gagal menyimpan pengaturan pengingat.', error);
  }
};

exports.getMyReminderSettings = async (req, res) => {
  try {
    await ensureDonorTables();

    const userId = ensureAuthenticatedUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Pengguna belum terautentikasi.' });
    }

    const [rows] = await db.query(
      `SELECT reminder_enabled, reminder_type, day_of_month, month_of_year, reminder_time
       FROM donor_reminder_settings
       WHERE user_id = ?
       LIMIT 1`,
      [userId]
    );

    return res.json({
      success: true,
      data: rows[0] ? { ...rows[0], reminder_enabled: Boolean(rows[0].reminder_enabled) } : null,
    });
  } catch (error) {
    return respondServerError(res, 'Gagal mengambil pengaturan pengingat.', error);
  }
};

exports.getAdminDonorRequests = async (req, res) => {
  try {
    await ensureDonorTables();

    const [rows] = await db.query(
      `SELECT r.id, r.user_id, r.request_type, r.status, r.requester_note, r.admin_note, r.resolved_by, r.resolved_at, r.created_at, r.updated_at,
              stats.request_count,
              u.full_name, u.email, u.phone, u.is_donor
       FROM donor_status_requests r
       JOIN (
         SELECT user_id, MAX(id) AS latest_id, COUNT(*) AS request_count
         FROM donor_status_requests
         GROUP BY user_id
       ) stats ON stats.latest_id = r.id
       JOIN users u ON u.id = r.user_id
       ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at DESC`
    );

    return res.json({
      success: true,
      data: annotateSubmissionHierarchy(
        rows.map((row) => ({ ...row, is_donor: Boolean(row.is_donor) }))
      ),
    });
  } catch (error) {
    return respondServerError(res, 'Gagal mengambil daftar pengajuan donatur.', error);
  }
};

exports.reviewDonorRequest = async (req, res) => {
  const connection = await db.getConnection();
  try {
    await ensureDonorTables();

    const reviewerId = ensureAuthenticatedUserId(req);
    if (!reviewerId) {
      connection.release();
      return res.status(401).json({ success: false, message: 'Pengguna belum terautentikasi.' });
    }

    const requestId = parseIdParam(req.params.id);
    if (!requestId) {
      connection.release();
      return res.status(400).json({ success: false, message: 'ID pengajuan donatur tidak valid.' });
    }

    const action = typeof req.body.action === 'string' ? req.body.action.trim().toLowerCase() : '';
    if (!['approve', 'reject', 'reset'].includes(action)) {
      connection.release();
      return res.status(400).json({ success: false, message: 'Aksi review tidak valid.' });
    }

    const adminNoteResult = normalizeOptionalText(req.body.admin_note, MAX_ADMIN_NOTE_LENGTH, 'Admin note');
    if (adminNoteResult?.error) {
      connection.release();
      return res.status(400).json({ success: false, message: adminNoteResult.error });
    }

    await connection.beginTransaction();

    const [rows] = await connection.query(
      'SELECT id, user_id, request_type, status FROM donor_status_requests WHERE id = ? LIMIT 1',
      [requestId]
    );
    const request = rows[0];
    if (!request) {
      await connection.rollback();
      connection.release();
      return res.status(404).json({ success: false, message: 'Pengajuan donatur tidak ditemukan.' });
    }

    if (action !== 'reset' && request.status !== 'pending') {
      await connection.rollback();
      connection.release();
      return res.status(400).json({ success: false, message: 'Pengajuan donatur ini sudah pernah direview.' });
    }

    if (action === 'reset' && request.status === 'pending') {
      await connection.rollback();
      connection.release();
      return res.status(400).json({ success: false, message: 'Pengajuan donatur ini sudah berstatus menunggu.' });
    }

    if (action === 'approve') {
      const nextDonorFlag = request.request_type === 'become_donor' ? 1 : 0;
      await connection.query(
        'UPDATE users SET is_donor = ?, updated_at = NOW() WHERE id = ?',
        [nextDonorFlag, request.user_id]
      );
    } else if (action === 'reset' && request.status === 'approved') {
      const revertedDonorFlag = request.request_type === 'become_donor' ? 0 : 1;
      await connection.query(
        'UPDATE users SET is_donor = ?, updated_at = NOW() WHERE id = ?',
        [revertedDonorFlag, request.user_id]
      );
    }

    await connection.query(
      `UPDATE donor_status_requests
       SET status = ?, admin_note = ?, resolved_by = ?, resolved_at = NOW(), updated_at = NOW()
       WHERE id = ?`,
      [
        action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'pending',
        adminNoteResult?.value || null,
        reviewerId,
        requestId,
      ]
    );

    await logDonorAudit(connection, {
      actor_user_id: reviewerId,
      target_user_id: request.user_id,
      entity_type: 'donor_request',
      entity_id: requestId,
      action:
        action === 'approve'
          ? 'approve_request'
          : action === 'reject'
            ? 'reject_request'
            : 'reset_request',
      from_status: request.status,
      to_status: action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'pending',
      note: adminNoteResult?.value || null,
      metadata: {
        request_type: request.request_type,
      },
    });

    await connection.commit();
    connection.release();

    return res.json({ success: true, message: 'Donor request updated successfully.' });
  } catch (error) {
    await connection.rollback();
    connection.release();
    return respondServerError(res, 'Error reviewing donor request.', error);
  }
};

exports.getAdminDonationSubmissions = async (req, res) => {
  try {
    await ensureDonorTables();
    const { page, limit, offset } = normalizePagination(req.query.page, req.query.limit, 50);

    const [rows] = await db.query(
      `SELECT s.id, s.user_id, s.submission_thread_id, s.appeal_parent_submission_id, s.amount, s.payment_date, s.proof_image, s.note, s.status, s.admin_note, s.reviewed_by, s.reviewed_at, s.linked_donation_id, s.created_at, s.updated_at,
              u.full_name, u.email, u.phone, u.is_donor
       FROM donor_donation_submissions s
       JOIN users u ON u.id = s.user_id
       ORDER BY CASE
         WHEN s.status = 'waiting_verification' THEN 0
         WHEN s.status = 'need_confirmation' THEN 1
         ELSE 2
       END, s.created_at DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    const [countRows] = await db.query(
      `SELECT COUNT(*) AS total
       FROM donor_donation_submissions`
    );

    return res.json({
      success: true,
      data: annotateSubmissionHierarchy(
        rows.map((row) => ({ ...row, is_donor: Boolean(row.is_donor) }))
      ),
      pagination: {
        total: Number(countRows[0]?.total || 0),
        page,
        limit,
      },
    });
  } catch (error) {
    return respondServerError(res, 'Gagal mengambil daftar pengajuan donasi.', error);
  }
};

exports.getAdminDonorInsights = async (req, res) => {
  try {
    await ensureDonorTables();

    const range = typeof req.query.range === 'string' ? req.query.range.trim().toLowerCase() : '90d';
    const sortBy = typeof req.query.sort_by === 'string' ? req.query.sort_by.trim().toLowerCase() : 'total';
    const safeSort = ['total', 'count', 'latest'].includes(sortBy) ? sortBy : 'total';
    const startDate = range === 'all' ? null : getRangeStartDate(range);

    const [activeDonorRows] = await db.query(
      `SELECT COUNT(*) AS total_active_donors
       FROM users
       WHERE is_donor = 1`
    );

    const donationParams = [];
    let donationWhere = '';
    if (startDate) {
      donationWhere = 'WHERE d.donation_date >= ?';
      donationParams.push(formatDateOnly(startDate));
    }

    const [donationRows] = await db.query(
      `SELECT
         d.user_id,
         d.amount,
         d.donation_date,
         u.full_name,
         u.email,
         u.phone
       FROM donations d
       JOIN users u ON u.id = d.user_id
       ${donationWhere}
       ORDER BY d.donation_date ASC, d.id ASC`,
      donationParams
    );

    const donorMap = new Map();
    let totalAmount = 0;
    let donationCount = 0;

    for (const row of donationRows) {
      const amount = Number(row.amount || 0);
      const donationDate = parseSafeDate(row.donation_date);
      totalAmount += amount;
      donationCount += 1;

      if (!donorMap.has(row.user_id)) {
        donorMap.set(row.user_id, {
          user_id: row.user_id,
          full_name: row.full_name,
          email: row.email,
          phone: row.phone,
          total_amount: 0,
          donation_count: 0,
          latest_donation_at: donationDate ? formatMySqlDateTime(donationDate) : null,
        });
      }

      const donor = donorMap.get(row.user_id);
      donor.total_amount += amount;
      donor.donation_count += 1;
      if (donationDate) {
        const currentLatest = parseSafeDate(donor.latest_donation_at);
        if (!currentLatest || donationDate > currentLatest) {
          donor.latest_donation_at = formatMySqlDateTime(donationDate);
        }
      }
    }

    const leaderboard = Array.from(donorMap.values()).map((donor) => ({
      ...donor,
      average_amount: donor.donation_count > 0 ? donor.total_amount / donor.donation_count : 0,
      whatsapp_link: buildWhatsappLink(donor.phone),
    }));

    leaderboard.sort((left, right) => {
      if (safeSort === 'count') {
        if (right.donation_count !== left.donation_count) {
          return right.donation_count - left.donation_count;
        }
        return right.total_amount - left.total_amount;
      }

      if (safeSort === 'latest') {
        return new Date(right.latest_donation_at || 0).getTime() - new Date(left.latest_donation_at || 0).getTime();
      }

      if (right.total_amount !== left.total_amount) {
        return right.total_amount - left.total_amount;
      }
      return right.donation_count - left.donation_count;
    });

    const topContributor = leaderboard[0] || null;
    const averageDonation = donationCount > 0 ? totalAmount / donationCount : 0;

    const trendMap = new Map();
    const useDailyTrend = range !== 'all' && ['30d', '90d'].includes(range);

    donationRows.forEach((row) => {
      const date = parseSafeDate(row.donation_date);
      if (!date) {
        return;
      }
      const key = useDailyTrend ? formatDateOnly(date) : formatMonthKey(date);
      const label = useDailyTrend
        ? new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(date)
        : formatMonthLabel(key);

      if (!trendMap.has(key)) {
        trendMap.set(key, {
          key,
          label,
          total_amount: 0,
          donation_count: 0,
        });
      }

      const bucket = trendMap.get(key);
      bucket.total_amount += Number(row.amount || 0);
      bucket.donation_count += 1;
    });

    const trend = Array.from(trendMap.values())
      .sort((left, right) => left.key.localeCompare(right.key))
      .slice(-8);

    const distribution = leaderboard.slice(0, 5).map((donor) => ({
      name: donor.full_name,
      total_amount: donor.total_amount,
    }));

    return res.json({
      success: true,
      data: {
        filters: {
          range,
          sort_by: safeSort,
          start_date: startDate ? formatDateOnly(startDate) : null,
        },
        summary: {
          total_active_donors: Number(activeDonorRows[0]?.total_active_donors || 0),
          active_contributors: leaderboard.length,
          total_amount: totalAmount,
          donation_count: donationCount,
          average_donation: averageDonation,
          top_contributor_name: topContributor?.full_name || null,
          top_contributor_amount: topContributor?.total_amount || 0,
        },
        leaderboard: leaderboard.slice(0, 10),
        trend,
        distribution,
      },
    });
  } catch (error) {
    logger.error('Get admin donor insights error', error, {
      admin_id: req.user?.id,
      range: req.query?.range,
      sort_by: req.query?.sort_by,
    });
    const range = typeof req.query.range === 'string' ? req.query.range.trim().toLowerCase() : '90d';
    const sortBy = typeof req.query.sort_by === 'string' ? req.query.sort_by.trim().toLowerCase() : 'total';
    const safeSort = ['total', 'count', 'latest'].includes(sortBy) ? sortBy : 'total';

    return res.json({
      success: true,
      data: {
        filters: {
          range,
          sort_by: safeSort,
          start_date: null,
        },
        summary: {
          total_active_donors: 0,
          active_contributors: 0,
          total_amount: 0,
          donation_count: 0,
          average_donation: 0,
          top_contributor_name: null,
          top_contributor_amount: 0,
        },
        leaderboard: [],
        trend: [],
        distribution: [],
      },
      warning: 'Donor insights fallback is being used.',
    });
  }
};

exports.getAdminDonorIntegrityDebug = async (req, res) => {
  try {
    await ensureDonorTables();

    const [approvedSubmissions] = await db.query(
      `SELECT
         s.id AS submission_id,
         s.user_id AS submission_user_id,
         s.amount AS submission_amount,
         s.payment_date AS submission_payment_date,
         s.status AS submission_status,
         s.linked_donation_id,
         s.created_at AS submission_created_at,
         u.full_name,
         u.email,
         d.id AS donation_id,
         d.user_id AS donation_user_id,
         d.amount AS donation_amount,
         d.donation_date,
         d.created_at AS donation_created_at
       FROM donor_donation_submissions s
       LEFT JOIN users u ON u.id = s.user_id
       LEFT JOIN donations d ON d.id = s.linked_donation_id
       WHERE s.status = 'approved'
       ORDER BY s.created_at DESC, s.id DESC`
    );

    const issues = [];

    for (const row of approvedSubmissions) {
      const problemTypes = [];

      if (!row.linked_donation_id) {
        problemTypes.push('missing_linked_donation_id');
      }

      if (row.linked_donation_id && !row.donation_id) {
        problemTypes.push('linked_donation_row_missing');
      }

      if (!row.submission_user_id) {
        problemTypes.push('submission_user_missing');
      }

      if (!row.full_name && !row.email) {
        problemTypes.push('submission_user_record_missing');
      }

      if (row.donation_id && (!Number.isFinite(Number(row.donation_amount)) || Number(row.donation_amount) <= 0)) {
        problemTypes.push('invalid_donation_amount');
      }

      if (row.donation_id && Number(row.donation_user_id) !== Number(row.submission_user_id)) {
        problemTypes.push('donation_user_mismatch');
      }

      if (row.donation_id && Number(row.donation_amount) !== Number(row.submission_amount)) {
        problemTypes.push('donation_amount_mismatch');
      }

      const submissionDate = parseSafeDate(row.submission_payment_date);
      const donationDate = parseSafeDate(row.donation_date);
      if (
        row.donation_id &&
        submissionDate &&
        donationDate &&
        submissionDate.getTime() !== donationDate.getTime()
      ) {
        problemTypes.push('donation_date_mismatch');
      }

      if (problemTypes.length > 0) {
        issues.push({
          submission_id: row.submission_id,
          submission_status: row.submission_status,
          submission_user_id: row.submission_user_id,
          donor_name: row.full_name,
          donor_email: row.email,
          linked_donation_id: row.linked_donation_id,
          submission_amount: Number(row.submission_amount || 0),
          submission_payment_date: row.submission_payment_date,
          donation_id: row.donation_id || null,
          donation_user_id: row.donation_user_id || null,
          donation_amount: row.donation_amount === null ? null : Number(row.donation_amount),
          donation_date: row.donation_date || null,
          issue_types: problemTypes,
        });
      }
    }

    const [orphanDonationRows] = await db.query(
      `SELECT
         d.id AS donation_id,
         d.user_id,
         d.amount,
         d.donation_date,
         d.created_at
       FROM donations d
       LEFT JOIN donor_donation_submissions s ON s.linked_donation_id = d.id
       WHERE s.id IS NULL
       ORDER BY d.created_at DESC, d.id DESC`
    );

    const recapDiagnosis = {
      recap_reads_from: 'donations',
      recap_query_status: 'ok',
      likely_cause:
        issues.length > 0
          ? issues.some((issue) =>
              issue.issue_types.some((type) =>
                ['missing_linked_donation_id', 'linked_donation_row_missing'].includes(type)
              )
            )
            ? 'missing_donation_rows_or_broken_linkage'
            : 'invalid_or_mismatched_donation_rows'
          : 'no_integrity_issue_detected_in_approved_submission_linkage',
      note:
        'Admin insights aggregate from the donations table. If approved submissions are not represented there correctly, recap totals will not increase.',
    };

    return res.json({
      success: true,
      data: {
        summary: {
          total_approved_submissions_checked: approvedSubmissions.length,
          total_inconsistent_records: issues.length,
          total_orphan_donations_without_submission_link: orphanDonationRows.length,
        },
        recap_diagnosis: recapDiagnosis,
        inconsistent_records: issues,
        orphan_donations: orphanDonationRows.map((row) => ({
          donation_id: row.donation_id,
          user_id: row.user_id,
          amount: row.amount === null ? null : Number(row.amount),
          donation_date: row.donation_date,
          created_at: row.created_at,
        })),
      },
    });
  } catch (error) {
    return respondServerError(res, 'Error checking donor data integrity.', error);
  }
};

exports.streamAdminDonationProof = async (req, res) => {
  try {
    await ensureDonorTables();

    const submissionId = parseIdParam(req.params.id);
    if (!submissionId) {
      return res.status(400).json({ success: false, message: 'ID pengajuan donasi tidak valid.' });
    }

    const [rows] = await db.query(
      `SELECT id, proof_image
       FROM donor_donation_submissions
       WHERE id = ?
       LIMIT 1`,
      [submissionId]
    );
    const submission = rows[0];
    if (!submission) {
      return res.status(404).json({ success: false, message: 'Bukti donasi tidak ditemukan.' });
    }

    const absolutePath = resolveProofAbsolutePath(submission.proof_image);
    if (!absolutePath || !fs.existsSync(absolutePath)) {
      return res.status(404).json({ success: false, message: 'File bukti donasi tidak ditemukan.' });
    }

    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    return res.sendFile(absolutePath);
  } catch (error) {
    return respondServerError(res, 'Gagal memuat bukti donasi.', error);
  }
};

exports.reviewDonationSubmission = async (req, res) => {
  const connection = await db.getConnection();
  try {
    await ensureDonorTables();

    const reviewerId = ensureAuthenticatedUserId(req);
    if (!reviewerId) {
      connection.release();
      return res.status(401).json({ success: false, message: 'Pengguna belum terautentikasi.' });
    }

    const submissionId = parseIdParam(req.params.id);
    if (!submissionId) {
      connection.release();
      return res.status(400).json({ success: false, message: 'ID pengajuan donasi tidak valid.' });
    }

    const action = typeof req.body.action === 'string' ? req.body.action.trim().toLowerCase() : '';
    if (!['approve', 'reject', 'need_confirmation', 'reset'].includes(action)) {
      connection.release();
      return res.status(400).json({ success: false, message: 'Aksi review tidak valid.' });
    }

    const adminNoteResult = normalizeOptionalText(req.body.admin_note, MAX_ADMIN_NOTE_LENGTH, 'Admin note');
    if (adminNoteResult?.error) {
      connection.release();
      return res.status(400).json({ success: false, message: adminNoteResult.error });
    }

    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT id, user_id, amount, payment_date, note, status, linked_donation_id
       FROM donor_donation_submissions
       WHERE id = ?
       LIMIT 1`,
      [submissionId]
    );
    const submission = rows[0];
    if (!submission) {
      await connection.rollback();
      connection.release();
      return res.status(404).json({ success: false, message: 'Donation submission not found.' });
    }

    if (
      action !== 'reset' &&
      !['waiting_verification', 'need_confirmation'].includes(submission.status)
    ) {
      await connection.rollback();
      connection.release();
      return res.status(400).json({
        success: false,
        message: 'Only submissions waiting for review can be processed.',
      });
    }

    if (action === 'reset' && !['approved', 'rejected', 'need_confirmation'].includes(submission.status)) {
      await connection.rollback();
      connection.release();
      return res.status(400).json({
        success: false,
        message: 'Only approved, rejected, or need confirmation submissions can be reset to pending.',
      });
    }

    let linkedDonationId = submission.linked_donation_id;
    const nextStatus =
      action === 'approve'
        ? 'approved'
        : action === 'reject'
          ? 'rejected'
          : action === 'need_confirmation'
            ? 'need_confirmation'
            : 'waiting_verification';

    if (action === 'approve' && linkedDonationId) {
      const linkedDonation = await getDonationById(connection, linkedDonationId, submission.user_id);
      if (!linkedDonation) {
        linkedDonationId = null;
      }
    }

    if (action === 'approve' && !linkedDonationId) {
      const [result] = await connection.query(
        `INSERT INTO donations (user_id, amount, notes, donation_date, created_at)
         VALUES (?, ?, ?, ?, NOW())`,
        [
          submission.user_id,
          submission.amount,
          submission.note || 'Approved from donor proof submission',
          submission.payment_date,
        ]
      );
      linkedDonationId = result.insertId;
    }

    if (action === 'reset' && submission.status === 'approved' && linkedDonationId) {
      await connection.query(
        'DELETE FROM donations WHERE id = ? AND user_id = ? LIMIT 1',
        [linkedDonationId, submission.user_id]
      );
      linkedDonationId = null;
    }

    await connection.query(
      `UPDATE donor_donation_submissions
       SET status = ?, admin_note = ?, reviewed_by = ?, reviewed_at = NOW(), linked_donation_id = ?, updated_at = NOW()
       WHERE id = ?`,
      [nextStatus, adminNoteResult?.value || null, reviewerId, linkedDonationId || null, submissionId]
    );

    await logDonorAudit(connection, {
      actor_user_id: reviewerId,
      target_user_id: submission.user_id,
      entity_type: 'donation_submission',
      entity_id: submissionId,
      action: action === 'reset' ? 'reset_submission' : `${action}_submission`,
      from_status: submission.status,
      to_status: nextStatus,
      note: adminNoteResult?.value || null,
      metadata: {
        linked_donation_id: linkedDonationId || null,
      },
    });

    await connection.commit();
    connection.release();

    return res.json({ success: true, message: 'Pengajuan donasi berhasil direview.' });
  } catch (error) {
    await connection.rollback();
    connection.release();
    return respondServerError(res, 'Gagal mereview pengajuan donasi.', error);
  }
};

exports.getAdminDonorContacts = async (req, res) => {
  try {
    await ensureDonorTables();

    const [rows] = await db.query(
      `SELECT id, full_name, email, phone, status, is_donor
       FROM users
       WHERE is_donor = 1
       ORDER BY full_name ASC`
    );

    return res.json({
      success: true,
      data: rows.map((row) => ({
        id: row.id,
        full_name: row.full_name,
        email: row.email,
        phone: row.phone,
        status: row.status,
        is_donor: Boolean(row.is_donor),
        whatsapp_link: buildWhatsappLink(row.phone),
      })),
    });
  } catch (error) {
    return respondServerError(res, 'Gagal mengambil kontak donatur.', error);
  }
};

exports.createAdminManualDonation = async (req, res) => {
  const connection = await db.getConnection();
  let transactionStarted = false;
  try {
    await ensureDonorTables();

    const adminId = ensureAuthenticatedUserId(req);
    if (!adminId) {
      connection.release();
      return res.status(401).json({ success: false, message: 'Pengguna belum terautentikasi.' });
    }

    const userId = parseIdParam(req.body.user_id);
    if (!userId) {
      connection.release();
      return res.status(400).json({ success: false, message: 'ID pengguna donatur wajib diisi.' });
    }

    const amountResult = parsePositiveAmount(req.body.amount);
    if (amountResult.error) {
      connection.release();
      return res.status(400).json({ success: false, message: amountResult.error });
    }

    const paymentDateResult = req.body.payment_date
      ? parsePaymentDate(req.body.payment_date)
      : { value: formatMySqlDateTime(new Date()) };
    if (paymentDateResult.error) {
      connection.release();
      return res.status(400).json({ success: false, message: paymentDateResult.error });
    }

    const noteResult = normalizeOptionalText(req.body.note, MAX_SUBMISSION_NOTE_LENGTH, 'Donation note');
    if (noteResult?.error) {
      connection.release();
      return res.status(400).json({ success: false, message: noteResult.error });
    }

    const [userRows] = await connection.query(
      'SELECT id, full_name, email, is_donor, status FROM users WHERE id = ? LIMIT 1',
      [userId]
    );
    const user = userRows[0];
    if (!user) {
      connection.release();
      return res.status(404).json({ success: false, message: 'Donor user not found.' });
    }

    if (!Boolean(user.is_donor)) {
      connection.release();
      return res.status(400).json({ success: false, message: 'Target user is not marked as donor.' });
    }

    const note = noteResult?.value
      ? `${noteResult.value} (input manual admin)`
      : 'Donasi diinput manual oleh admin';

    await connection.beginTransaction();
    transactionStarted = true;

    const [result] = await connection.query(
      `INSERT INTO donations (user_id, amount, notes, donation_date, created_at)
       VALUES (?, ?, ?, ?, NOW())`,
      [userId, amountResult.value, note, paymentDateResult.value]
    );

    await logDonorAudit(connection, {
      actor_user_id: adminId,
      target_user_id: userId,
      entity_type: 'donation_submission',
      entity_id: result.insertId,
      action: 'create_manual_donation',
      from_status: null,
      to_status: 'approved',
      note,
      metadata: {
        source: 'admin_manual',
        amount: amountResult.value,
        donation_date: paymentDateResult.value,
      },
    });

    await connection.commit();
    transactionStarted = false;
    connection.release();

    return res.status(201).json({
      success: true,
      data: {
        id: result.insertId,
        user_id: userId,
        donor_name: user.full_name,
        donor_email: user.email,
        amount: amountResult.value,
        donation_date: paymentDateResult.value,
        notes: note,
        created_by: adminId,
      },
    });
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
    }
    connection.release();
    return respondServerError(res, 'Error creating manual donor donation.', error);
  }
};

exports.cancelAdminManualDonation = async (req, res) => {
  const connection = await db.getConnection();
  let transactionStarted = false;
  try {
    await ensureDonorTables();

    const adminId = ensureAuthenticatedUserId(req);
    if (!adminId) {
      connection.release();
      return res.status(401).json({ success: false, message: 'Pengguna belum terautentikasi.' });
    }

    const donationId = parseIdParam(req.params.id);
    if (!donationId) {
      connection.release();
      return res.status(400).json({ success: false, message: 'ID donasi manual tidak valid.' });
    }

    await connection.beginTransaction();
    transactionStarted = true;

    const [donationRows] = await connection.query(
      `SELECT d.id, d.user_id, d.amount, d.notes, d.donation_date, u.full_name, u.email
       FROM donations d
       JOIN users u ON u.id = d.user_id
       WHERE d.id = ?
       LIMIT 1`,
      [donationId]
    );
    const donation = donationRows[0];

    if (!donation) {
      await connection.rollback();
      transactionStarted = false;
      connection.release();
      return res.status(404).json({ success: false, message: 'Donasi tidak ditemukan.' });
    }

    const [submissionRows] = await connection.query(
      `SELECT id
       FROM donor_donation_submissions
       WHERE linked_donation_id = ?
       LIMIT 1`,
      [donationId]
    );

    if (submissionRows.length > 0) {
      await connection.rollback();
      transactionStarted = false;
      connection.release();
      return res.status(409).json({
        success: false,
        message: 'Donasi dari bukti transfer tidak bisa dibatalkan dari menu donasi manual.',
      });
    }

    const [auditRows] = await connection.query(
      `SELECT id
       FROM donor_audit_logs
       WHERE entity_id = ?
         AND action = 'create_manual_donation'
       ORDER BY created_at DESC
       LIMIT 1`,
      [donationId]
    );

    if (auditRows.length === 0) {
      await connection.rollback();
      transactionStarted = false;
      connection.release();
      return res.status(409).json({
        success: false,
        message: 'Donasi ini tidak terdeteksi sebagai input manual admin, jadi tidak bisa dibatalkan dari sini.',
      });
    }

    await connection.query('DELETE FROM donations WHERE id = ? LIMIT 1', [donationId]);

    await logDonorAudit(connection, {
      actor_user_id: adminId,
      target_user_id: donation.user_id,
      entity_type: 'donation_submission',
      entity_id: donationId,
      action: 'cancel_manual_donation',
      from_status: 'approved',
      to_status: 'cancelled',
      note: 'Input donasi manual admin dibatalkan.',
      metadata: {
        source: 'admin_manual',
        amount: Number(donation.amount || 0),
        donation_date: donation.donation_date,
      },
    });

    await connection.commit();
    transactionStarted = false;
    connection.release();

    return res.json({
      success: true,
      message: 'Donasi manual berhasil dibatalkan.',
      data: {
        id: donationId,
        user_id: donation.user_id,
        donor_name: donation.full_name,
        donor_email: donation.email,
      },
    });
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
    }
    connection.release();
    return respondServerError(res, 'Gagal membatalkan donasi manual admin.', error);
  }
};
