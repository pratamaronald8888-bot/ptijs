const db = require('../config/database');
const logger = require('../utils/logger');
const MAX_REVIEW_COMMENT_LENGTH = 2000;
const ensureEventsTables = async () => true;

const getMemberProfileId = async (userId) => {
  const [profile] = await db.query('SELECT id FROM member_profiles WHERE user_id = ? LIMIT 1', [userId]);
  return profile[0]?.id || null;
};

const parseEventId = (value) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const normalizeReviewPayload = (body = {}) => {
  const rating = Number.parseInt(body.rating, 10);
  const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
  return {
    rating,
    comment,
  };
};

const validateReviewPayload = (payload) => {
  if (!Number.isInteger(payload.rating) || payload.rating < 1 || payload.rating > 5) {
    return 'Rating harus antara 1 sampai 5.';
  }

  if (payload.comment.length > MAX_REVIEW_COMMENT_LENGTH) {
    return `Komentar terlalu panjang. Maksimal ${MAX_REVIEW_COMMENT_LENGTH} karakter.`;
  }

  return null;
};

const getAttendedRegistration = async (eventId, userId) => {
  const memberId = await getMemberProfileId(userId);
  if (!memberId) return null;

  const [rows] = await db.query(
    `SELECT id, event_id, member_id, registration_status
     FROM event_registrations
     WHERE event_id = ? AND member_id = ? AND registration_status = 'attended'
     LIMIT 1`,
    [eventId, memberId]
  );

  return rows[0] || null;
};

const getEventReviewSummarySelect = () => `
  COALESCE(review_stats.review_count, 0) AS review_count,
  COALESCE(review_stats.average_rating, 0) AS average_rating
`;

const parseBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return value === 1;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(normalized)) {
      return true;
    }
    if (['0', 'false', 'no', 'off', ''].includes(normalized)) {
      return false;
    }
  }

  return fallback;
};

const parseOptionalInt = (value) => {
  if (value === '' || value === null || typeof value === 'undefined') {
    return null;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? Number.NaN : parsed;
};

const normalizeDateValue = (value) => {
  if (value === '' || value === null || typeof value === 'undefined') {
    return '';
  }

  const normalized = String(value).trim();
  if (!normalized) {
    return '';
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    return normalized;
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return normalized.slice(0, 10);
  }

  return parsed.toISOString().slice(0, 10);
};

const getEventColumns = async () => {
  await ensureEventsTables();

  return {
    location: 'location_name',
    category: 'category',
    capacity: 'capacity',
    speaker: 'speaker',
    topic: 'topic',
    isRoutine: 'is_routine',
    routineType: 'routine_type',
    dayOfWeek: 'day_of_week',
    weekOfMonth: 'week_of_month',
    dayOfMonth: 'day_of_month',
    hasSpeaker: 'has_speaker',
    endTimeMode: 'end_time_mode',
    useCapacity: 'use_capacity',
    hideParticipantCount: 'hide_participant_count',
    minimumParticipants: 'minimum_participants',
    isHoliday: 'is_holiday',
    holidayNote: 'holiday_note',
    sortOrder: 'sort_order',
    status: 'status',
    coverImage: 'cover_image',
    deletedAt: 'deleted_at',
    createdBy: 'created_by',
  };
};

const buildPublishedEventsQuery = (columns) => {
  const selectFields = [
    'id',
    'title',
    'description',
    'date',
    'start_time',
    'end_time',
    columns.location ? `${columns.location} AS location` : 'NULL AS location',
    columns.category ? columns.category : 'NULL AS category',
    columns.capacity ? columns.capacity : 'NULL AS capacity',
    columns.speaker ? columns.speaker : 'NULL AS speaker',
    columns.topic ? columns.topic : 'NULL AS topic',
    columns.isRoutine ? `${columns.isRoutine} AS is_routine` : '0 AS is_routine',
    columns.routineType ? `${columns.routineType} AS routine_type` : 'NULL AS routine_type',
    columns.dayOfWeek ? `${columns.dayOfWeek} AS day_of_week` : 'NULL AS day_of_week',
    columns.weekOfMonth ? `${columns.weekOfMonth} AS week_of_month` : 'NULL AS week_of_month',
    columns.dayOfMonth ? `${columns.dayOfMonth} AS day_of_month` : 'NULL AS day_of_month',
    columns.hasSpeaker ? `${columns.hasSpeaker} AS has_speaker` : '0 AS has_speaker',
    columns.endTimeMode ? `${columns.endTimeMode} AS end_time_mode` : "'fixed' AS end_time_mode",
    columns.useCapacity ? `${columns.useCapacity} AS use_capacity` : '0 AS use_capacity',
    columns.hideParticipantCount ? `${columns.hideParticipantCount} AS hide_participant_count` : '0 AS hide_participant_count',
    columns.minimumParticipants ? `${columns.minimumParticipants} AS minimum_participants` : 'NULL AS minimum_participants',
    columns.isHoliday ? `${columns.isHoliday} AS is_holiday` : '0 AS is_holiday',
    columns.holidayNote ? `${columns.holidayNote} AS holiday_note` : 'NULL AS holiday_note',
    columns.sortOrder ? `${columns.sortOrder} AS sort_order` : '0 AS sort_order',
    columns.status ? columns.status : 'NULL AS status',
    columns.coverImage ? `${columns.coverImage} AS cover_image` : 'NULL AS cover_image',
    getEventReviewSummarySelect(),
  ];

  const whereClauses = [];
  if (columns.status) {
    whereClauses.push(`${columns.status} = 'published'`);
  }
  if (columns.deletedAt) {
    whereClauses.push(`${columns.deletedAt} IS NULL`);
  }

  return `
    SELECT ${selectFields.join(', ')}
    FROM events
    LEFT JOIN (
      SELECT event_id, COUNT(*) AS review_count, ROUND(AVG(rating), 1) AS average_rating
      FROM event_reviews
      GROUP BY event_id
    ) review_stats ON review_stats.event_id = events.id
    ${whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : ''}
    ORDER BY
      COALESCE(${columns.sortOrder || '0'}, 0) ASC,
      CASE WHEN ${columns.isRoutine || 0} = 1 THEN 0 ELSE 1 END ASC,
      CASE WHEN ${columns.isRoutine || 0} = 1 THEN COALESCE(${columns.dayOfWeek || 'NULL'}, 99) ELSE 99 END ASC,
      CASE WHEN ${columns.isRoutine || 0} = 1 THEN COALESCE(${columns.weekOfMonth || 'NULL'}, 99) ELSE 99 END ASC,
      CASE WHEN ${columns.isRoutine || 0} = 1 THEN COALESCE(${columns.dayOfMonth || 'NULL'}, 99) ELSE 99 END ASC,
      CASE WHEN date IS NULL THEN 1 ELSE 0 END ASC,
      date ASC,
      start_time ASC
    LIMIT 100
  `;
};

const buildAdminSelect = (columns) => `
  SELECT
    e.id,
    e.title,
    e.description,
    e.date,
    e.start_time,
    e.end_time,
    ${columns.location ? `e.${columns.location}` : 'NULL'} AS location,
    ${columns.category ? `e.${columns.category}` : 'NULL'} AS category,
    ${columns.capacity ? `e.${columns.capacity}` : 'NULL'} AS capacity,
    ${columns.speaker ? `e.${columns.speaker}` : 'NULL'} AS speaker,
    ${columns.topic ? `e.${columns.topic}` : 'NULL'} AS topic,
    ${columns.isRoutine ? `e.${columns.isRoutine}` : '0'} AS is_routine,
    ${columns.routineType ? `e.${columns.routineType}` : 'NULL'} AS routine_type,
    ${columns.dayOfWeek ? `e.${columns.dayOfWeek}` : 'NULL'} AS day_of_week,
    ${columns.weekOfMonth ? `e.${columns.weekOfMonth}` : 'NULL'} AS week_of_month,
    ${columns.dayOfMonth ? `e.${columns.dayOfMonth}` : 'NULL'} AS day_of_month,
    ${columns.hasSpeaker ? `e.${columns.hasSpeaker}` : '0'} AS has_speaker,
    ${columns.endTimeMode ? `e.${columns.endTimeMode}` : "'fixed'"} AS end_time_mode,
    ${columns.useCapacity ? `e.${columns.useCapacity}` : '0'} AS use_capacity,
    ${columns.hideParticipantCount ? `e.${columns.hideParticipantCount}` : '0'} AS hide_participant_count,
    ${columns.minimumParticipants ? `e.${columns.minimumParticipants}` : 'NULL'} AS minimum_participants,
    ${columns.isHoliday ? `e.${columns.isHoliday}` : '0'} AS is_holiday,
    ${columns.holidayNote ? `e.${columns.holidayNote}` : 'NULL'} AS holiday_note,
    ${columns.sortOrder ? `e.${columns.sortOrder}` : '0'} AS sort_order,
    ${columns.status ? `e.${columns.status}` : 'NULL'} AS status,
    ${columns.coverImage ? `e.${columns.coverImage}` : 'NULL'} AS cover_image,
    e.created_at,
    e.updated_at,
    COALESCE(registration_stats.registered_count, 0) AS registered_count,
    COALESCE(review_stats.review_count, 0) AS review_count,
    COALESCE(review_stats.average_rating, 0) AS average_rating
  FROM events e
  LEFT JOIN (
    SELECT event_id, COUNT(*) AS registered_count
    FROM event_registrations
    WHERE registration_status = 'registered'
    GROUP BY event_id
  ) registration_stats ON registration_stats.event_id = e.id
  LEFT JOIN (
    SELECT event_id, COUNT(*) AS review_count, ROUND(AVG(rating), 1) AS average_rating
    FROM event_reviews
    GROUP BY event_id
  ) review_stats ON review_stats.event_id = e.id
  ${columns.deletedAt ? `WHERE e.${columns.deletedAt} IS NULL` : ''}
`;

const normalizeEventPayload = (body = {}, file = null) => ({
  title: typeof body.title === 'string' ? body.title.trim() : '',
  description: typeof body.description === 'string' ? body.description.trim() || null : null,
  category: typeof body.category === 'string' ? body.category : 'general',
  is_routine: parseBoolean(body.is_routine, typeof body.category === 'string' && body.category === 'routine'),
  routine_type: typeof body.routine_type === 'string' ? body.routine_type || null : null,
  day_of_week: parseOptionalInt(body.day_of_week),
  week_of_month: parseOptionalInt(body.week_of_month),
  day_of_month: parseOptionalInt(body.day_of_month),
  date: normalizeDateValue(body.date) || null,
  start_time: typeof body.start_time === 'string' ? body.start_time || null : null,
  end_time: typeof body.end_time === 'string' ? body.end_time || null : null,
  end_time_mode: typeof body.end_time_mode === 'string' && body.end_time_mode === 'until_finished' ? 'until_finished' : 'fixed',
  location: typeof body.location === 'string' ? body.location.trim() || null : null,
  use_capacity: parseBoolean(body.use_capacity, body.capacity !== '' && body.capacity !== null && typeof body.capacity !== 'undefined'),
  hide_participant_count: parseBoolean(body.hide_participant_count, false),
  minimum_participants: body.minimum_participants === '' || body.minimum_participants === null || typeof body.minimum_participants === 'undefined'
    ? null
    : parseOptionalInt(body.minimum_participants),
  is_holiday: parseBoolean(body.is_holiday, false),
  holiday_note: typeof body.holiday_note === 'string' ? body.holiday_note.trim() || null : null,
  capacity: body.capacity === '' || body.capacity === null || typeof body.capacity === 'undefined'
    ? null
    : parseOptionalInt(body.capacity),
  has_speaker: parseBoolean(body.has_speaker, typeof body.speaker === 'string' && body.speaker.trim() !== ''),
  speaker: typeof body.speaker === 'string' ? body.speaker.trim() || null : null,
  topic: typeof body.topic === 'string' ? body.topic.trim() || null : null,
  status: typeof body.status === 'string' ? body.status : 'draft',
  cover_image: file
    ? `/uploads/events/${file.filename}`
    : (typeof body.cover_image === 'string' ? body.cover_image.trim() || null : null),
});

const validateEventPayload = (payload) => {
  if (!payload.title) {
    return 'Title is required';
  }

  if (payload.category === 'routine' || payload.is_routine) {
    if (!payload.routine_type) {
      return 'Pilih pola event rutin terlebih dahulu';
    }

    if (payload.routine_type === 'weekly' && (payload.day_of_week === null || Number.isNaN(payload.day_of_week))) {
      return 'Pilih hari untuk event rutin mingguan';
    }

    if (payload.routine_type === 'monthly_date') {
      if (payload.day_of_month === null || Number.isNaN(payload.day_of_month)) {
        return 'Pilih tanggal bulanan untuk event rutin';
      }
      if (payload.day_of_month < 1 || payload.day_of_month > 31) {
        return 'Tanggal bulanan harus antara 1 sampai 31';
      }
    }

    if (payload.routine_type === 'monthly_weekday') {
      if (payload.week_of_month === null || Number.isNaN(payload.week_of_month) || payload.day_of_week === null || Number.isNaN(payload.day_of_week)) {
        return 'Pilih minggu ke berapa dan hari untuk event rutin bulanan';
      }
      if (payload.week_of_month < 1 || payload.week_of_month > 5) {
        return 'Minggu dalam bulan harus antara 1 sampai 5';
      }
    }
  } else if (!payload.date) {
    return 'Date is required';
  }

  if (payload.use_capacity && payload.capacity !== null && Number.isNaN(payload.capacity)) {
    return 'Capacity must be a valid number';
  }

  if (payload.capacity !== null && !Number.isNaN(payload.capacity) && payload.capacity < 1) {
    return 'Capacity minimal 1 peserta';
  }

  if (payload.minimum_participants !== null && Number.isNaN(payload.minimum_participants)) {
    return 'Minimum peserta harus berupa angka yang valid';
  }

  if (payload.minimum_participants !== null && payload.minimum_participants < 1) {
    return 'Minimum peserta minimal 1';
  }

  if (
    payload.use_capacity &&
    payload.capacity !== null &&
    payload.minimum_participants !== null &&
    !Number.isNaN(payload.capacity) &&
    !Number.isNaN(payload.minimum_participants) &&
    payload.minimum_participants > payload.capacity
  ) {
    return 'Minimum peserta tidak boleh lebih besar dari kapasitas';
  }

  if (payload.day_of_week !== null && (Number.isNaN(payload.day_of_week) || payload.day_of_week < 0 || payload.day_of_week > 6)) {
    return 'Hari rutin tidak valid';
  }

  return null;
};

const sanitizePayloadForPersistence = (payload) => {
  const nextPayload = { ...payload };

  if (nextPayload.category === 'routine' || nextPayload.is_routine) {
    nextPayload.is_routine = true;
    nextPayload.date = null;
  } else {
    nextPayload.is_routine = false;
    nextPayload.routine_type = null;
    nextPayload.day_of_week = null;
    nextPayload.week_of_month = null;
    nextPayload.day_of_month = null;
  }

  if (nextPayload.routine_type !== 'monthly_weekday') {
    nextPayload.week_of_month = null;
  }

  if (nextPayload.routine_type !== 'monthly_date') {
    nextPayload.day_of_month = null;
  }

  if (nextPayload.routine_type === 'monthly_date') {
    nextPayload.day_of_week = null;
  }

  if (nextPayload.end_time_mode === 'until_finished') {
    nextPayload.end_time = null;
  }

  if (!nextPayload.has_speaker) {
    nextPayload.speaker = null;
    nextPayload.topic = null;
  }

  if (!nextPayload.use_capacity) {
    nextPayload.capacity = null;
  }

  if (nextPayload.minimum_participants !== null && Number.isNaN(nextPayload.minimum_participants)) {
    nextPayload.minimum_participants = null;
  }

  if (nextPayload.is_holiday) {
    nextPayload.use_capacity = false;
    nextPayload.capacity = null;
    nextPayload.hide_participant_count = true;
    nextPayload.minimum_participants = null;
    nextPayload.has_speaker = false;
    nextPayload.speaker = null;
    nextPayload.topic = null;
  } else {
    nextPayload.holiday_note = null;
  }

  return nextPayload;
};

// Get published events (all members/public)
exports.getPublishedEvents = async (req, res) => {
  try {
    const columns = await getEventColumns();
    const [events] = await db.query(buildPublishedEventsQuery(columns));

    res.status(200).json({
      success: true,
      message: 'Daftar event publik berhasil diambil.',
      data: { events },
    });
  } catch (error) {
    logger.error('Get published events error', error);
    res.status(500).json({ success: false, message: 'Gagal mengambil data event.' });
  }
};

// Get all events for admin
exports.getAllEvents = async (req, res) => {
  try {
    const columns = await getEventColumns();
    const [events] = await db.query(
      `${buildAdminSelect(columns)} ORDER BY COALESCE(e.${columns.sortOrder || 'id'}, 0) ASC, e.date DESC, e.start_time DESC`
    );

    res.status(200).json({
      success: true,
      message: 'Daftar event berhasil diambil.',
      data: { events },
    });
  } catch (error) {
    logger.error('Get all events error', error, { admin_id: req.user?.id });
    res.status(500).json({ success: false, message: 'Gagal mengambil data event.' });
  }
};

// Create event (admin)
exports.createEvent = async (req, res) => {
  try {
    const columns = await getEventColumns();
    const payload = sanitizePayloadForPersistence(normalizeEventPayload(req.body, req.file || null));
    const validationError = validateEventPayload(payload);

    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const insertColumns = ['title', 'description', 'date', 'start_time', 'end_time'];
    const insertValues = [payload.title, payload.description, payload.date, payload.start_time, payload.end_time];

    if (columns.location) {
      insertColumns.push(columns.location);
      insertValues.push(payload.location);
    }
    if (columns.category) {
      insertColumns.push(columns.category);
      insertValues.push(payload.category);
    }
    if (columns.capacity) {
      insertColumns.push(columns.capacity);
      insertValues.push(payload.capacity);
    }
    if (columns.speaker) {
      insertColumns.push(columns.speaker);
      insertValues.push(payload.speaker);
    }
    if (columns.topic) {
      insertColumns.push(columns.topic);
      insertValues.push(payload.topic);
    }
    if (columns.isRoutine) {
      insertColumns.push(columns.isRoutine);
      insertValues.push(payload.is_routine ? 1 : 0);
    }
    if (columns.routineType) {
      insertColumns.push(columns.routineType);
      insertValues.push(payload.routine_type);
    }
    if (columns.dayOfWeek) {
      insertColumns.push(columns.dayOfWeek);
      insertValues.push(payload.day_of_week);
    }
    if (columns.weekOfMonth) {
      insertColumns.push(columns.weekOfMonth);
      insertValues.push(payload.week_of_month);
    }
    if (columns.dayOfMonth) {
      insertColumns.push(columns.dayOfMonth);
      insertValues.push(payload.day_of_month);
    }
    if (columns.hasSpeaker) {
      insertColumns.push(columns.hasSpeaker);
      insertValues.push(payload.has_speaker ? 1 : 0);
    }
    if (columns.endTimeMode) {
      insertColumns.push(columns.endTimeMode);
      insertValues.push(payload.end_time_mode);
    }
    if (columns.useCapacity) {
      insertColumns.push(columns.useCapacity);
      insertValues.push(payload.use_capacity ? 1 : 0);
    }
    if (columns.hideParticipantCount) {
      insertColumns.push(columns.hideParticipantCount);
      insertValues.push(payload.hide_participant_count ? 1 : 0);
    }
    if (columns.minimumParticipants) {
      insertColumns.push(columns.minimumParticipants);
      insertValues.push(payload.minimum_participants);
    }
    if (columns.isHoliday) {
      insertColumns.push(columns.isHoliday);
      insertValues.push(payload.is_holiday ? 1 : 0);
    }
    if (columns.holidayNote) {
      insertColumns.push(columns.holidayNote);
      insertValues.push(payload.holiday_note);
    }
    if (columns.sortOrder) {
      insertColumns.push(columns.sortOrder);
      insertValues.push(Date.now());
    }
    if (columns.status) {
      insertColumns.push(columns.status);
      insertValues.push(payload.status);
    }
    if (columns.coverImage) {
      insertColumns.push(columns.coverImage);
      insertValues.push(payload.cover_image);
    }
    if (columns.createdBy) {
      insertColumns.push(columns.createdBy);
      insertValues.push(req.user.id);
    }

    insertColumns.push('created_at', 'updated_at');
    const placeholders = insertColumns.map(() => '?');
    insertValues.push(new Date(), new Date());

    const [result] = await db.query(
      `INSERT INTO events (${insertColumns.join(', ')}) VALUES (${placeholders.join(', ')})`,
      insertValues
    );

    const [createdRows] = await db.query(`${buildAdminSelect(columns)} AND e.id = ?`, [result.insertId]);

    res.status(201).json({
      success: true,
      message: 'Event berhasil dibuat.',
      data: { event: createdRows[0] || { id: result.insertId } },
    });
  } catch (error) {
    logger.error('Create event error', error, { admin_id: req.user?.id });
    res.status(500).json({ success: false, message: 'Gagal membuat event.' });
  }
};

// Update event (admin)
exports.updateEvent = async (req, res) => {
  try {
    const columns = await getEventColumns();
    const { id } = req.params;
    const payload = sanitizePayloadForPersistence(normalizeEventPayload(req.body, req.file || null));
    const validationError = validateEventPayload(payload);

    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const updates = [
      'title = ?',
      'description = ?',
      'date = ?',
      'start_time = ?',
      'end_time = ?',
    ];
    const updateValues = [payload.title, payload.description, payload.date, payload.start_time, payload.end_time];

    if (columns.location) {
      updates.push(`${columns.location} = ?`);
      updateValues.push(payload.location);
    }
    if (columns.category) {
      updates.push(`${columns.category} = ?`);
      updateValues.push(payload.category);
    }
    if (columns.capacity) {
      updates.push(`${columns.capacity} = ?`);
      updateValues.push(payload.capacity);
    }
    if (columns.speaker) {
      updates.push(`${columns.speaker} = ?`);
      updateValues.push(payload.speaker);
    }
    if (columns.topic) {
      updates.push(`${columns.topic} = ?`);
      updateValues.push(payload.topic);
    }
    if (columns.isRoutine) {
      updates.push(`${columns.isRoutine} = ?`);
      updateValues.push(payload.is_routine ? 1 : 0);
    }
    if (columns.routineType) {
      updates.push(`${columns.routineType} = ?`);
      updateValues.push(payload.routine_type);
    }
    if (columns.dayOfWeek) {
      updates.push(`${columns.dayOfWeek} = ?`);
      updateValues.push(payload.day_of_week);
    }
    if (columns.weekOfMonth) {
      updates.push(`${columns.weekOfMonth} = ?`);
      updateValues.push(payload.week_of_month);
    }
    if (columns.dayOfMonth) {
      updates.push(`${columns.dayOfMonth} = ?`);
      updateValues.push(payload.day_of_month);
    }
    if (columns.hasSpeaker) {
      updates.push(`${columns.hasSpeaker} = ?`);
      updateValues.push(payload.has_speaker ? 1 : 0);
    }
    if (columns.endTimeMode) {
      updates.push(`${columns.endTimeMode} = ?`);
      updateValues.push(payload.end_time_mode);
    }
    if (columns.useCapacity) {
      updates.push(`${columns.useCapacity} = ?`);
      updateValues.push(payload.use_capacity ? 1 : 0);
    }
    if (columns.hideParticipantCount) {
      updates.push(`${columns.hideParticipantCount} = ?`);
      updateValues.push(payload.hide_participant_count ? 1 : 0);
    }
    if (columns.minimumParticipants) {
      updates.push(`${columns.minimumParticipants} = ?`);
      updateValues.push(payload.minimum_participants);
    }
    if (columns.isHoliday) {
      updates.push(`${columns.isHoliday} = ?`);
      updateValues.push(payload.is_holiday ? 1 : 0);
    }
    if (columns.holidayNote) {
      updates.push(`${columns.holidayNote} = ?`);
      updateValues.push(payload.holiday_note);
    }
    if (columns.status) {
      updates.push(`${columns.status} = ?`);
      updateValues.push(payload.status);
    }
    if (columns.coverImage) {
      updates.push(`${columns.coverImage} = ?`);
      updateValues.push(payload.cover_image);
    }

    updates.push('updated_at = ?');
    updateValues.push(new Date(), id);

    const deletedCondition = columns.deletedAt ? `AND ${columns.deletedAt} IS NULL` : '';
    const [result] = await db.query(
      `UPDATE events SET ${updates.join(', ')} WHERE id = ? ${deletedCondition}`,
      updateValues
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Event tidak ditemukan.' });
    }

    const [updatedRows] = await db.query(`${buildAdminSelect(columns)} AND e.id = ?`, [id]);

    res.status(200).json({
      success: true,
      message: 'Event berhasil diperbarui.',
      data: { event: updatedRows[0] || null },
    });
  } catch (error) {
    logger.error('Update event error', error, { admin_id: req.user?.id, event_id: req.params?.id });
    res.status(500).json({ success: false, message: 'Gagal memperbarui event.' });
  }
};

// Delete event (admin)
exports.deleteEvent = async (req, res) => {
  try {
    const columns = await getEventColumns();
    const { id } = req.params;

    let result;
    if (columns.deletedAt) {
      [result] = await db.query(
        `UPDATE events SET ${columns.deletedAt} = NOW(), updated_at = NOW() WHERE id = ? AND ${columns.deletedAt} IS NULL`,
        [id]
      );
    } else {
      [result] = await db.query('DELETE FROM events WHERE id = ?', [id]);
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Event tidak ditemukan.' });
    }

    res.status(200).json({
      success: true,
      message: 'Event berhasil dihapus.',
    });
  } catch (error) {
    logger.error('Delete event error', error, { admin_id: req.user?.id, event_id: req.params?.id });
    res.status(500).json({ success: false, message: 'Gagal menghapus event.' });
  }
};

// Reorder events (admin)
exports.reorderEvents = async (req, res) => {
  let connection;

  try {
    const columns = await getEventColumns();
    if (!columns.sortOrder) {
      return res.status(400).json({ success: false, message: 'Pengurutan event belum tersedia.' });
    }

    const eventIds = Array.isArray(req.body?.event_ids) ? req.body.event_ids : null;
    if (!eventIds || eventIds.length === 0) {
      return res.status(400).json({ success: false, message: 'event_ids wajib diisi.' });
    }

    const normalizedIds = eventIds
      .map((id) => Number.parseInt(id, 10))
      .filter((id) => !Number.isNaN(id));

    if (normalizedIds.length !== eventIds.length) {
      return res.status(400).json({ success: false, message: 'event_ids berisi nilai yang tidak valid.' });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    for (const [index, eventId] of normalizedIds.entries()) {
      await connection.query(
        `UPDATE events
         SET ${columns.sortOrder} = ?, updated_at = NOW()
         WHERE id = ? ${columns.deletedAt ? `AND ${columns.deletedAt} IS NULL` : ''}`,
        [index + 1, eventId]
      );
    }

    await connection.commit();

    const [events] = await db.query(
      `${buildAdminSelect(columns)} ORDER BY COALESCE(e.${columns.sortOrder}, 0) ASC, e.date DESC, e.start_time DESC`
    );

    res.status(200).json({
      success: true,
      message: 'Urutan event berhasil diperbarui.',
      data: { events },
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    logger.error('Reorder events error', error, { admin_id: req.user?.id });
    res.status(500).json({ success: false, message: 'Gagal memperbarui urutan event.' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

// Get current member event registration summary
exports.getMyRegisteredEvents = async (req, res) => {
  try {
    const userId = req.user.id;
    const columns = await getEventColumns();

    const [profile] = await db.query(
      'SELECT id FROM member_profiles WHERE user_id = ?',
      [userId]
    );

    if (profile.length === 0) {
      return res.status(200).json({ success: true, message: 'Profil member belum tersedia.', data: { total_registered: 0, events: [] } });
    }

    const memberId = profile[0].id;
    const deletedFilter = columns.deletedAt ? `AND e.${columns.deletedAt} IS NULL` : '';
    const publishedFilter = columns.status ? `AND e.${columns.status} = 'published'` : '';

    const [registrations] = await db.query(
      `SELECT
         e.id,
         e.title,
         e.date,
         e.start_time,
         e.end_time,
       ${columns.location ? `e.${columns.location}` : 'NULL'} AS location,
       ${columns.category ? `e.${columns.category}` : 'NULL'} AS category,
       ${columns.status ? `e.${columns.status}` : 'NULL'} AS status
       ${columns.isRoutine ? `, e.${columns.isRoutine} AS is_routine` : ', 0 AS is_routine'}
       ${columns.routineType ? `, e.${columns.routineType} AS routine_type` : ', NULL AS routine_type'}
       ${columns.dayOfWeek ? `, e.${columns.dayOfWeek} AS day_of_week` : ', NULL AS day_of_week'}
       ${columns.weekOfMonth ? `, e.${columns.weekOfMonth} AS week_of_month` : ', NULL AS week_of_month'}
       ${columns.dayOfMonth ? `, e.${columns.dayOfMonth} AS day_of_month` : ', NULL AS day_of_month'}
       ${columns.endTimeMode ? `, e.${columns.endTimeMode} AS end_time_mode` : ", 'fixed' AS end_time_mode"}
       ${columns.isHoliday ? `, e.${columns.isHoliday} AS is_holiday` : ', 0 AS is_holiday'}
       ${columns.holidayNote ? `, e.${columns.holidayNote} AS holiday_note` : ', NULL AS holiday_note'}
       , er.id AS registration_id
       , er.registration_status
       FROM event_registrations er
       JOIN events e ON er.event_id = e.id
       WHERE er.member_id = ?
       ${deletedFilter}
       ${publishedFilter}
       ORDER BY COALESCE(e.${columns.sortOrder || 'id'}, 0) ASC, e.date ASC`,
      [memberId]
    );

    res.status(200).json({
      success: true,
      message: 'Daftar event terdaftar berhasil diambil.',
      data: {
        total_registered: registrations.length,
        events: registrations,
      },
    });
  } catch (error) {
    logger.error('Get my registered events error', error, { user_id: req.user?.id });
    res.status(500).json({ success: false, message: 'Gagal mengambil event terdaftar.' });
  }
};

exports.getMyEventReview = async (req, res) => {
  try {
    const eventId = parseEventId(req.params.id);
    if (!eventId) {
      return res.status(400).json({ success: false, message: 'ID event tidak valid.' });
    }

    const userId = req.user.id;
    const attendedRegistration = await getAttendedRegistration(eventId, userId);
    const [rows] = await db.query(
      `SELECT id, event_id, user_id, attendance_id, rating, comment, created_at, updated_at
       FROM event_reviews
       WHERE event_id = ? AND user_id = ?
       LIMIT 1`,
      [eventId, userId]
    );

    return res.status(200).json({
      success: true,
      message: 'Review event berhasil diambil.',
      data: {
        can_review: Boolean(attendedRegistration),
        attendance_id: attendedRegistration?.id || null,
        review: rows[0] || null,
      },
    });
  } catch (error) {
    logger.error('Get my event review error', error, { user_id: req.user?.id, event_id: req.params?.id });
    return res.status(500).json({ success: false, message: 'Gagal mengambil review event.' });
  }
};

exports.upsertMyEventReview = async (req, res) => {
  try {
    const eventId = parseEventId(req.params.id);
    if (!eventId) {
      return res.status(400).json({ success: false, message: 'ID event tidak valid.' });
    }

    const payload = normalizeReviewPayload(req.body);
    const validationError = validateReviewPayload(payload);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }

    const userId = req.user.id;
    const attendedRegistration = await getAttendedRegistration(eventId, userId);
    if (!attendedRegistration) {
      return res.status(403).json({
        success: false,
        message: 'Hanya peserta dengan attendance valid yang dapat memberi review event ini.',
      });
    }

    await db.query(
      `INSERT INTO event_reviews (event_id, user_id, attendance_id, rating, comment, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE
         attendance_id = VALUES(attendance_id),
         rating = VALUES(rating),
         comment = VALUES(comment),
         updated_at = NOW()`,
      [eventId, userId, attendedRegistration.id, payload.rating, payload.comment || null]
    );

    const [rows] = await db.query(
      `SELECT id, event_id, user_id, attendance_id, rating, comment, created_at, updated_at
       FROM event_reviews
       WHERE event_id = ? AND user_id = ?
       LIMIT 1`,
      [eventId, userId]
    );

    return res.status(200).json({
      success: true,
      message: 'Review event berhasil disimpan.',
      data: rows[0] || null,
    });
  } catch (error) {
    logger.error('Upsert event review error', error, { user_id: req.user?.id, event_id: req.params?.id });
    return res.status(500).json({ success: false, message: 'Gagal menyimpan review event.' });
  }
};

exports.getEventReviewsAdmin = async (req, res) => {
  try {
    const eventId = parseEventId(req.params.id);
    if (!eventId) {
      return res.status(400).json({ success: false, message: 'ID event tidak valid.' });
    }

    const [eventRows] = await db.query(
      'SELECT id, title FROM events WHERE id = ? LIMIT 1',
      [eventId]
    );
    if (eventRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Event tidak ditemukan.' });
    }

    const [reviews] = await db.query(
      `SELECT
         er.id,
         er.event_id,
         er.user_id,
         er.attendance_id,
         er.rating,
         er.comment,
         er.created_at,
         er.updated_at,
         u.full_name,
         u.email
       FROM event_reviews er
       JOIN users u ON u.id = er.user_id
       WHERE er.event_id = ?
       ORDER BY er.updated_at DESC, er.id DESC`,
      [eventId]
    );

    const reviewCount = reviews.length;
    const averageRating = reviewCount > 0
      ? Number((reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / reviewCount).toFixed(1))
      : 0;

    return res.status(200).json({
      success: true,
      message: 'Daftar review event berhasil diambil.',
      data: {
        event: eventRows[0],
        summary: {
          review_count: reviewCount,
          average_rating: averageRating,
        },
        reviews,
      },
    });
  } catch (error) {
    logger.error('Get admin event reviews error', error, { admin_id: req.user?.id, event_id: req.params?.id });
    return res.status(500).json({ success: false, message: 'Gagal mengambil daftar review event.' });
  }
};
