const whatsappService = require('../services/whatsappService');

const getStatus = async (_req, res) => {
  res.json({
    success: true,
    data: whatsappService.getStatus(),
  });
};

const getBroadcasts = async (_req, res) => {
  const broadcasts = await whatsappService.getRecentBroadcasts();
  res.json({
    success: true,
    data: { broadcasts },
  });
};

const getMessages = async (req, res) => {
  const broadcastId = req.query.broadcast_id ? Number(req.query.broadcast_id) : null;
  const messages = await whatsappService.getRecentMessages(Number.isFinite(broadcastId) ? broadcastId : null);
  res.json({
    success: true,
    data: { messages },
  });
};

const getRecipients = async (req, res) => {
  const recipients = await whatsappService.getRecipientCandidates({
    search: req.query.search,
    limit: req.query.limit,
  });

  res.json({
    success: true,
    data: { recipients },
  });
};

const createBroadcast = async (req, res) => {
  try {
    const result = await whatsappService.enqueueBroadcast({
      title: req.body?.title,
      audience: req.body?.audience,
      message: req.body?.message,
      customPhone: req.body?.custom_phone,
      selectedUserIds: req.body?.selected_user_ids,
      createdBy: req.user?.id,
    });

    res.status(201).json({
      success: true,
      message: 'Broadcast WhatsApp masuk antrean.',
      data: result,
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : 'Gagal membuat broadcast WhatsApp.',
    });
  }
};

const processQueue = async (_req, res) => {
  const result = await whatsappService.processQueue();
  res.json({
    success: true,
    message: 'Processor WhatsApp selesai dijalankan.',
    data: result,
  });
};

module.exports = {
  createBroadcast,
  getBroadcasts,
  getMessages,
  getRecipients,
  getStatus,
  processQueue,
};
