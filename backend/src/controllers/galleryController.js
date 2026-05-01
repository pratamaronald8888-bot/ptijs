const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const { createMissingSchemaError, hasColumns, hasIndexes } = require('../utils/queryGuards');

const GALLERY_BASE_SELECT = `
  SELECT g.*, u.full_name as uploaded_by_name
  FROM gallery g
  LEFT JOIN users u ON g.uploaded_by = u.id
`;

let gallerySchemaValidated = false;
const publicRoot = path.join(__dirname, '../../public');

const getGalleryAssetAbsolutePath = (fileUrl) => {
  const normalizedPath = String(fileUrl || '').trim();

  if (!normalizedPath.startsWith('/uploads/')) {
    return null;
  }

  return path.join(publicRoot, normalizedPath.replace(/^\/+/, ''));
};

const galleryAssetExists = (row) => {
  if (!row?.file_url) {
    return false;
  }

  const assetPath = getGalleryAssetAbsolutePath(row.file_url);
  if (!assetPath) {
    return true;
  }

  return fs.existsSync(assetPath);
};

const filterRowsWithExistingAssets = (rows) => rows.filter(galleryAssetExists);

const assertGallerySchemaReady = async () => {
  if (gallerySchemaValidated) {
    return true;
  }

  const [columnRows] = await db.query('SHOW COLUMNS FROM gallery');
  const existingColumns = new Set(columnRows.map((row) => String(row.Field || '').toLowerCase()));

  const [indexRows] = await db.query('SHOW INDEX FROM gallery');
  const existingIndexes = new Set(indexRows.map((row) => String(row.Key_name || '').toLowerCase()));

  if (
    !hasColumns(existingColumns, ['post_key', 'display_order', 'post_order']) ||
    !hasIndexes(existingIndexes, ['idx_gallery_post_key', 'idx_gallery_post_order'])
  ) {
    throw createMissingSchemaError(
      'Gallery schema is missing production migration columns or indexes. Apply the database migrations before starting the app.'
    );
  }

  gallerySchemaValidated = true;
  return true;
};

const getUploadedFiles = (req) => {
  if (Array.isArray(req.files)) {
    return req.files;
  }

  if (req.files && typeof req.files === 'object') {
    return [...(req.files.images || []), ...(req.files.image || [])];
  }

  return req.file ? [req.file] : [];
};

const buildGroupKey = (row) => row.post_key || `single-${row.id}`;

const buildPostCondition = (row) => {
  if (row.post_key) {
    return {
      clause: 'g.post_key = ? AND g.deleted_at IS NULL',
      rawClause: 'post_key = ? AND deleted_at IS NULL',
      params: [row.post_key],
    };
  }

  return {
    clause: 'g.id = ? AND g.deleted_at IS NULL',
    rawClause: 'id = ? AND deleted_at IS NULL',
    params: [row.id],
  };
};

const normalizeDisplayOrderForPost = async (connection, row) => {
  const postCondition = buildPostCondition(row);
  const [postRows] = await connection.query(
    `SELECT id
     FROM gallery
     WHERE ${postCondition.rawClause}
     ORDER BY display_order ASC, created_at ASC`,
    postCondition.params
  );

  for (const [index, postRow] of postRows.entries()) {
    await connection.query(
      'UPDATE gallery SET display_order = ?, updated_at = NOW() WHERE id = ?',
      [index, postRow.id]
    );
  }
};

// Upload image(s) to gallery
exports.uploadImage = async (req, res) => {
  let connection;

  try {
    await assertGallerySchemaReady();

    const userId = req.user.id;
    const {
      title,
      description,
      category = 'general',
      status = 'draft',
      append_to_post_id: appendToPostId,
      post_key: requestedPostKey,
    } = req.body;
    const files = getUploadedFiles(req);

    if (files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one image file is required',
      });
    }

    const insertedIds = [];

    connection = await db.getConnection();
    await connection.beginTransaction();

    let safeTitle = (title || '').trim() || files[0].originalname || 'Untitled';
    let safeDescription = (description || '').trim() || null;
    let safeCategory = category;
    let safeStatus = status;
    let postKey = `post-${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    let postOrder = Date.now();
    let nextDisplayOrder = 0;

    if (appendToPostId || requestedPostKey) {
      const [targetRows] = await connection.query(
        `SELECT *
         FROM gallery
         WHERE ${appendToPostId ? 'id = ?' : 'post_key = ?'}
           AND deleted_at IS NULL
         ORDER BY display_order ASC, created_at ASC
         LIMIT 1`,
        [appendToPostId || requestedPostKey]
      );

      if (targetRows.length === 0) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: 'Target gallery post not found',
        });
      }

      const targetRow = targetRows[0];

      if (targetRow.uploaded_by !== userId && req.user.role !== 'admin') {
        await connection.rollback();
        return res.status(403).json({
          success: false,
          message: 'Unauthorized to add images to this post',
        });
      }

      postKey = targetRow.post_key || `post-${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      postOrder = Number(targetRow.post_order || Date.now());
      safeTitle = (title || '').trim() || targetRow.title || safeTitle;
      safeDescription = typeof description === 'string'
        ? ((description || '').trim() || null)
        : (targetRow.description || null);
      safeCategory = typeof category === 'string' ? category : (targetRow.category || 'general');
      safeStatus = typeof status === 'string' ? status : (targetRow.status || 'draft');

      if (!targetRow.post_key) {
        await connection.query(
          'UPDATE gallery SET post_key = ?, post_order = ?, updated_at = NOW() WHERE id = ?',
          [postKey, postOrder, targetRow.id]
        );
      }

      const [orderRows] = await connection.query(
        `SELECT COUNT(*) as total
         FROM gallery
         WHERE ${targetRow.post_key ? 'post_key = ?' : '(id = ? OR post_key = ?)'}
           AND deleted_at IS NULL`,
        targetRow.post_key ? [postKey] : [targetRow.id, postKey]
      );

      nextDisplayOrder = Number(orderRows[0]?.total || 0);
    }

    for (const [index, file] of files.entries()) {
      const fileUrl = `/uploads/gallery/${file.filename}`;
      const [result] = await connection.query(
        `INSERT INTO gallery (
          file_url, title, description, file_type, category, file_size, mime_type,
          status, post_key, display_order, post_order, uploaded_by, created_at, updated_at
        )
         VALUES (?, ?, ?, 'image', ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          fileUrl,
          safeTitle,
          safeDescription,
          safeCategory,
          file.size || null,
          file.mimetype || null,
          safeStatus,
          postKey,
          nextDisplayOrder + index,
          postOrder,
          userId,
        ]
      );

      insertedIds.push(result.insertId);
    }

    await connection.commit();

    const [createdRows] = await db.query(
      `${GALLERY_BASE_SELECT}
       WHERE g.id IN (${insertedIds.map(() => '?').join(',')})
       ORDER BY g.display_order ASC, g.created_at ASC`,
      insertedIds
    );

    res.status(201).json({
      success: true,
      message: files.length > 1 ? 'Post galeri berhasil diunggah.' : 'Gambar berhasil diunggah.',
      data: {
        id: createdRows[0]?.id || null,
        post_key: postKey,
        title: safeTitle,
        description: safeDescription,
        image_count: createdRows.length,
        cover_image_url: createdRows[0]?.file_url || null,
        items: createdRows,
      },
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    res.status(500).json({
      success: false,
      message: 'Gagal mengunggah gambar.',
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

exports.submitCommunityPost = async (req, res) => {
  req.body = {
    ...req.body,
    status: 'draft',
    category: req.body?.category || 'community',
  };

  return exports.uploadImage(req, res);
};

exports.getMyCommunityPosts = async (req, res) => {
  try {
    await assertGallerySchemaReady();

    const userId = req.user.id;
    const [rows] = await db.query(
      `${GALLERY_BASE_SELECT}
       WHERE g.deleted_at IS NULL
         AND g.uploaded_by = ?
         AND g.category = 'community'
       ORDER BY g.post_order DESC, g.created_at DESC, g.display_order ASC`,
      [userId]
    );

    const visibleRows = filterRowsWithExistingAssets(rows);
    const postKeys = new Set(visibleRows.map((row) => buildGroupKey(row)));
    const pendingPostKeys = new Set(
      visibleRows
        .filter((row) => row.status === 'draft')
        .map((row) => buildGroupKey(row))
    );
    const publishedPostKeys = new Set(
      visibleRows
        .filter((row) => row.status === 'published')
        .map((row) => buildGroupKey(row))
    );

    res.json({
      success: true,
      data: {
        items: visibleRows,
        summary: {
          total_posts: postKeys.size,
          pending_posts: pendingPostKeys.size,
          published_posts: publishedPostKeys.size,
          total_images: visibleRows.length,
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil submission komunitas.',
    });
  }
};

exports.getAdminGallery = async (req, res) => {
  try {
    await assertGallerySchemaReady();

    const page = Number.parseInt(req.query.page || '1', 10);
    const limit = Number.parseInt(req.query.limit || '12', 10);
    const offset = (page - 1) * limit;
    const { status, category, q } = req.query;
    const filters = ['g.deleted_at IS NULL'];
    const params = [];

    if (status) {
      filters.push('g.status = ?');
      params.push(status);
    }

    if (category) {
      filters.push('g.category = ?');
      params.push(category);
    }

    if (q) {
      filters.push('(g.title LIKE ? OR g.description LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }

    const [rows] = await db.query(
      `${GALLERY_BASE_SELECT}
       WHERE ${filters.join(' AND ')}
       ORDER BY g.post_order DESC, g.created_at DESC, g.display_order ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const [count] = await db.query(
      `SELECT COUNT(DISTINCT COALESCE(NULLIF(g.post_key, ''), CONCAT('single-', g.id))) as total
       FROM gallery g
       WHERE ${filters.join(' AND ')}`,
      params
    );

    const visibleRows = filterRowsWithExistingAssets(rows);
    const visibleTotal = visibleRows.length < limit ? offset + visibleRows.length : count[0].total;

    res.json({
      success: true,
      data: visibleRows,
      pagination: {
        total: visibleTotal,
        page,
        limit,
        pages: Math.ceil(visibleTotal / limit),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil galeri admin.',
    });
  }
};

// Get all gallery images (public)
exports.getGallery = async (req, res) => {
  try {
    await assertGallerySchemaReady();

    const page = Number.parseInt(req.query.page || '1', 10);
    const limit = Number.parseInt(req.query.limit || '12', 10);
    const offset = (page - 1) * limit;
    const { status, category, q } = req.query;
    const filters = ['g.deleted_at IS NULL'];
    const params = [];

    filters.push('g.status = ?');
    params.push('published');

    if (category) {
      filters.push('g.category = ?');
      params.push(category);
    }

    if (q) {
      filters.push('(g.title LIKE ? OR g.description LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }

    const [rows] = await db.query(
      `${GALLERY_BASE_SELECT}
       WHERE ${filters.join(' AND ')}
       ORDER BY g.post_order DESC, g.created_at DESC, g.display_order ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const [count] = await db.query(
      `SELECT COUNT(DISTINCT COALESCE(NULLIF(g.post_key, ''), CONCAT('single-', g.id))) as total
       FROM gallery g
       WHERE ${filters.join(' AND ')}`,
      params
    );

    const visibleRows = filterRowsWithExistingAssets(rows);

    const visibleTotal = visibleRows.length < limit ? offset + visibleRows.length : count[0].total;

    res.json({
      success: true,
      data: visibleRows,
      pagination: {
        total: visibleTotal,
        page,
        limit,
        pages: Math.ceil(visibleTotal / limit),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil galeri.',
    });
  }
};

// Get single gallery image / post
exports.getImageById = async (req, res) => {
  try {
    await assertGallerySchemaReady();

    const { id } = req.params;
    const [rows] = await db.query(
      `${GALLERY_BASE_SELECT}
       WHERE g.id = ? AND g.deleted_at IS NULL AND g.status = 'published'`,
      [id]
    );

    const visibleRows = filterRowsWithExistingAssets(rows);

    if (visibleRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Gambar tidak ditemukan.',
      });
    }

    const targetRow = visibleRows[0];
    const postCondition = buildPostCondition(targetRow);
    const [groupRows] = await db.query(
      `${GALLERY_BASE_SELECT}
       WHERE ${postCondition.clause} AND g.status = 'published'
       ORDER BY g.display_order ASC, g.created_at ASC`,
      postCondition.params
    );
    const visibleGroupRows = filterRowsWithExistingAssets(groupRows);

    if (visibleGroupRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Gambar tidak ditemukan.',
      });
    }

    res.json({
      success: true,
      data: visibleGroupRows[0],
      items: visibleGroupRows,
      post_key: targetRow.post_key || null,
      image_count: visibleGroupRows.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil gambar.',
    });
  }
};

// Update gallery post metadata
exports.updateImage = async (req, res) => {
  try {
    await assertGallerySchemaReady();

    const userId = req.user.id;
    const { id } = req.params;
    const { title, description, status, category, post_order, image_orders } = req.body || {};
    const [rows] = await db.query(
      'SELECT * FROM gallery WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Gambar tidak ditemukan.',
      });
    }

    if (rows[0].uploaded_by !== userId && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Tidak berwenang memperbarui gambar ini.',
      });
    }

    const updateFields = [];
    const updateParams = [];

    if (typeof title === 'string') {
      updateFields.push('title = ?');
      updateParams.push(title.trim() || 'Untitled');
    }

    if (typeof description === 'string') {
      updateFields.push('description = ?');
      updateParams.push(description.trim() || null);
    }

    if (typeof status === 'string') {
      updateFields.push('status = ?');
      updateParams.push(status);
    }

    if (typeof category === 'string') {
      updateFields.push('category = ?');
      updateParams.push(category);
    }

    if (typeof post_order === 'number' && Number.isFinite(post_order)) {
      updateFields.push('post_order = ?');
      updateParams.push(Math.trunc(post_order));
    }

    if (updateFields.length === 0 && !Array.isArray(image_orders)) {
      return res.status(400).json({
        success: false,
        message: 'Tidak ada perubahan yang dikirim.',
      });
    }

    const postCondition = buildPostCondition(rows[0]);
    const connection = await db.getConnection();

    try {
      await connection.beginTransaction();

      if (updateFields.length > 0) {
        updateFields.push('updated_at = NOW()');

        await connection.query(
          `UPDATE gallery SET ${updateFields.join(', ')} WHERE ${postCondition.rawClause}`,
          [...updateParams, ...postCondition.params]
        );
      }

      if (Array.isArray(image_orders)) {
        const allowedIds = new Set(rows[0].post_key
          ? (
              await connection.query(
                'SELECT id FROM gallery WHERE post_key = ? AND deleted_at IS NULL',
                [rows[0].post_key]
              )
            )[0].map((imageRow) => imageRow.id)
          : [rows[0].id]);

        for (const item of image_orders) {
          const imageId = Number(item?.id);
          const displayOrder = Number(item?.display_order);

          if (!allowedIds.has(imageId) || !Number.isFinite(displayOrder)) {
            continue;
          }

          await connection.query(
            'UPDATE gallery SET display_order = ?, updated_at = NOW() WHERE id = ? AND deleted_at IS NULL',
            [Math.trunc(displayOrder), imageId]
          );
        }

        await normalizeDisplayOrderForPost(connection, rows[0]);
      }

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    const [updatedRows] = await db.query(
      `${GALLERY_BASE_SELECT}
       WHERE ${postCondition.clause}
       ORDER BY g.display_order ASC, g.created_at ASC`,
      postCondition.params
    );

    res.json({
      success: true,
      message: 'Post galeri berhasil diperbarui.',
      data: updatedRows[0],
      items: updatedRows,
      image_count: updatedRows.length,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal memperbarui gambar.',
    });
  }
};

// Delete gallery post
exports.deleteImage = async (req, res) => {
  try {
    await assertGallerySchemaReady();

    const userId = req.user.id;
    const { id } = req.params;
    const [rows] = await db.query('SELECT * FROM gallery WHERE id = ?', [id]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Gambar tidak ditemukan.',
      });
    }

    if (rows[0].uploaded_by !== userId && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Tidak berwenang menghapus gambar ini.',
      });
    }

    const postCondition = buildPostCondition(rows[0]);
    const [result] = await db.query(
      `UPDATE gallery SET deleted_at = NOW(), updated_at = NOW() WHERE ${postCondition.rawClause}`,
      postCondition.params
    );

    res.json({
      success: true,
      message: result.affectedRows > 1 ? 'Post galeri berhasil dihapus.' : 'Gambar berhasil dihapus.',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal menghapus gambar.',
    });
  }
};

exports.deleteSinglePostImage = async (req, res) => {
  let connection;

  try {
    await assertGallerySchemaReady();

    const userId = req.user.id;
    const { itemId } = req.params;
    const [rows] = await db.query(
      'SELECT * FROM gallery WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      [itemId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Gambar tidak ditemukan.',
      });
    }

    if (rows[0].uploaded_by !== userId && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Tidak berwenang menghapus gambar ini.',
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    await connection.query(
      'UPDATE gallery SET deleted_at = NOW(), updated_at = NOW() WHERE id = ? AND deleted_at IS NULL',
      [itemId]
    );

    await normalizeDisplayOrderForPost(connection, rows[0]);
    await connection.commit();

    res.json({
      success: true,
      message: 'Gambar berhasil dihapus dari post.',
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    res.status(500).json({
      success: false,
      message: 'Gagal menghapus gambar dari post.',
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

// Search gallery posts
exports.searchGallery = async (req, res) => {
  try {
    await assertGallerySchemaReady();

    const { query } = req.query;
    const page = Number.parseInt(req.query.page || '1', 10);
    const limit = Number.parseInt(req.query.limit || '12', 10);
    const offset = (page - 1) * limit;

    if (!query || query.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Kata kunci pencarian wajib diisi.',
      });
    }

    const searchTerm = `%${query}%`;
    const [rows] = await db.query(
      `${GALLERY_BASE_SELECT}
       WHERE g.deleted_at IS NULL
         AND g.status = 'published'
         AND (g.title LIKE ? OR g.description LIKE ?)
       ORDER BY g.post_order DESC, g.created_at DESC, g.display_order ASC
       LIMIT ? OFFSET ?`,
      [searchTerm, searchTerm, limit, offset]
    );

    const [count] = await db.query(
      `SELECT COUNT(DISTINCT COALESCE(NULLIF(post_key, ''), CONCAT('single-', id))) as total
       FROM gallery
       WHERE deleted_at IS NULL
         AND status = 'published'
         AND (title LIKE ? OR description LIKE ?)`,
      [searchTerm, searchTerm]
    );

    const visibleRows = filterRowsWithExistingAssets(rows);

    const visibleTotal = visibleRows.length < limit ? offset + visibleRows.length : count[0].total;

    res.json({
      success: true,
      query,
      data: visibleRows,
      pagination: {
        total: visibleTotal,
        page,
        limit,
        pages: Math.ceil(visibleTotal / limit),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mencari galeri.',
    });
  }
};

// Get gallery statistics (admin only)
exports.getGalleryStats = async (req, res) => {
  try {
    await assertGallerySchemaReady();

    const [allRows] = await db.query(
      `${GALLERY_BASE_SELECT}
       WHERE g.deleted_at IS NULL
       ORDER BY g.post_order DESC, g.created_at DESC, g.display_order ASC`
    );

    const visibleRows = filterRowsWithExistingAssets(allRows);
    const visiblePostKeys = new Set(visibleRows.map((row) => buildGroupKey(row)));
    const publishedPostKeys = new Set(
      visibleRows
        .filter((row) => row.status === 'published')
        .map((row) => buildGroupKey(row))
    );
    const uploaders = new Set(
      visibleRows
        .map((row) => row.uploaded_by)
        .filter((value) => value !== null && value !== undefined)
    );

    const stats = {
      total_items: visiblePostKeys.size,
      total_images: visibleRows.filter((row) => row.file_type === 'image').length,
      published_items: publishedPostKeys.size,
      draft_items: new Set(
        visibleRows
          .filter((row) => row.status === 'draft')
          .map((row) => buildGroupKey(row))
      ).size,
      community_items: new Set(
        visibleRows
          .filter((row) => row.category === 'community')
          .map((row) => buildGroupKey(row))
      ).size,
      community_pending_items: new Set(
        visibleRows
          .filter((row) => row.category === 'community' && row.status === 'draft')
          .map((row) => buildGroupKey(row))
      ).size,
      total_uploaders: uploaders.size,
    };

    const recentImages = visibleRows.slice(0, 10);

    res.json({
      success: true,
      data: {
        statistics: stats,
        recent_uploads: recentImages,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil statistik galeri.',
    });
  }
};

// Bulk delete images (admin only)
exports.bulkDeleteImages = async (req, res) => {
  try {
    const imageIds = req.body.imageIds || req.body.image_ids;

    if (!imageIds || !Array.isArray(imageIds) || imageIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Array ID gambar yang valid wajib diisi.',
      });
    }

    const placeholders = imageIds.map(() => '?').join(',');
    const [result] = await db.query(
      `UPDATE gallery SET deleted_at = NOW(), updated_at = NOW() WHERE id IN (${placeholders})`,
      imageIds
    );

    res.json({
      success: true,
      message: `${result.affectedRows} gambar berhasil dihapus.`,
      deleted_count: result.affectedRows,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal menghapus gambar secara massal.',
    });
  }
};

exports.buildGroupKey = buildGroupKey;
