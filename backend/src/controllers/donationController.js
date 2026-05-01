const db = require('../config/database');

const MAX_PAGE_SIZE = 100;

const normalizePagination = (pageValue, limitValue, defaultLimit = 10) => {
  const page = Number.parseInt(pageValue, 10);
  const limit = Number.parseInt(limitValue, 10);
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

// Create a donation record
exports.createDonation = async (req, res) => {
  try {
    const userId = req.user.id;
    const { amount, notes } = req.body;
    
    // Validate input
    if (!amount || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Nominal donasi yang valid wajib diisi.'
      });
    }
    
    // Insert donation record
    const [result] = await db.query(
      `INSERT INTO donations (user_id, amount, notes, donation_date, created_at) 
       VALUES (?, ?, ?, NOW(), NOW())`,
      [userId, amount, notes || null]
    );
    
    res.status(201).json({
      success: true,
      message: 'Donasi berhasil dicatat.',
      data: {
        id: result.insertId,
        user_id: userId,
        amount,
        notes,
        donation_date: new Date().toISOString().split('T')[0]
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mencatat donasi.'
    });
  }
};

// Get member's donation history
exports.getDonations = async (req, res) => {
  try {
    const userId = req.user.id;
    const { page, limit, offset } = normalizePagination(req.query.page, req.query.limit, 10);
    const startDate = req.query.startDate;
    const endDate = req.query.endDate;
    
    let query = 'SELECT * FROM donations WHERE user_id = ?';
    let params = [userId];
    
    // Optional date filtering
    if (startDate && endDate) {
      query += ' AND donation_date BETWEEN ? AND ?';
      params.push(startDate, endDate);
    }
    
    query += ' ORDER BY donation_date DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));
    
    const [rows] = await db.query(query, params);
    
    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM donations WHERE user_id = ?';
    let countParams = [userId];
    if (startDate && endDate) {
      countQuery += ' AND donation_date BETWEEN ? AND ?';
      countParams.push(startDate, endDate);
    }
    
    const [count] = await db.query(countQuery, countParams);
    
    res.json({
      success: true,
      data: rows,
      pagination: {
        total: count[0].total,
        page,
        limit
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil riwayat donasi.'
    });
  }
};

// Get member's donation statistics
exports.getDonationStats = async (req, res) => {
  try {
    const userId = req.user.id;
    
    const [stats] = await db.query(
      `SELECT 
        COUNT(*) as total_donations,
        SUM(amount) as total_amount,
        AVG(amount) as average_donation,
        MAX(amount) as largest_donation,
        MIN(amount) as smallest_donation
       FROM donations 
       WHERE user_id = ?`,
      [userId]
    );
    
    res.json({
      success: true,
      data: stats[0] || {
        total_donations: 0,
        total_amount: 0,
        average_donation: 0,
        largest_donation: 0,
        smallest_donation: 0
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil statistik donasi.'
    });
  }
};

// Get all donations (admin only)
exports.getAllDonations = async (req, res) => {
  try {
    const { page, limit, offset } = normalizePagination(req.query.page, req.query.limit, 10);
    
    const [rows] = await db.query(
      `SELECT d.*, u.email, u.full_name 
       FROM donations d 
       JOIN users u ON d.user_id = u.id 
       ORDER BY d.donation_date DESC 
       LIMIT ? OFFSET ?`,
      [parseInt(limit), parseInt(offset)]
    );
    
    const [count] = await db.query('SELECT COUNT(*) as total FROM donations');
    
    res.json({
      success: true,
      data: rows,
      pagination: {
        total: count[0].total,
        page,
        limit
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil semua data donasi.'
    });
  }
};

// Get donation summary statistics (admin only)
exports.getDonationSummary = async (req, res) => {
  try {
    const [summary] = await db.query(
      `SELECT 
        COUNT(DISTINCT user_id) as total_donors,
        COUNT(*) as total_donations,
        SUM(amount) as total_collected,
        AVG(amount) as average_donation,
        MAX(amount) as largest_donation
       FROM donations`
    );
    
    res.json({
      success: true,
      data: summary[0]
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil ringkasan donasi.'
    });
  }
};

// Get donations by date range (admin only)
exports.getDonationsByDateRange = async (req, res) => {
  try {
    const { startDate, endDate } = req.body;
    
    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'Tanggal mulai dan tanggal akhir wajib diisi.'
      });
    }
    
    const [rows] = await db.query(
      `SELECT d.*, u.email, u.full_name 
       FROM donations d 
       JOIN users u ON d.user_id = u.id 
       WHERE d.donation_date BETWEEN ? AND ? 
       ORDER BY d.donation_date DESC`,
      [startDate, endDate]
    );
    
    const [totals] = await db.query(
      `SELECT 
        COUNT(*) as count,
        SUM(amount) as total
       FROM donations 
       WHERE donation_date BETWEEN ? AND ?`,
      [startDate, endDate]
    );
    
    res.json({
      success: true,
      data: rows,
      summary: {
        start_date: startDate,
        end_date: endDate,
        donation_count: totals[0].count,
        total_collected: totals[0].total || 0
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil donasi berdasarkan rentang tanggal.'
    });
  }
};

// Get monthly donation report (admin only)
exports.getMonthlyReport = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT 
        DATE_FORMAT(donation_date, '%Y-%m-01') as month,
        COUNT(*) as donation_count,
        SUM(amount) as total_amount,
        AVG(amount) as average_donation
       FROM donations 
       GROUP BY DATE_FORMAT(donation_date, '%Y-%m-01')
       ORDER BY month DESC`
    );
    
    res.json({
      success: true,
      data: rows
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil laporan donasi bulanan.'
    });
  }
};
