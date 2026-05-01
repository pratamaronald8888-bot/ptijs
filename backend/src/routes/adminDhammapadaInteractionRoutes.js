const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const adminDhammapadaInteractionController = require('../controllers/adminDhammapadaInteractionController');

const router = express.Router();

router.use(authMiddleware, roleMiddleware(['admin']));

router.get('/comments', adminDhammapadaInteractionController.getComments);
router.put('/comments/:id/moderation', adminDhammapadaInteractionController.moderateComment);
router.get('/reflections', adminDhammapadaInteractionController.getReflections);
router.put('/reflections/:id/moderation', adminDhammapadaInteractionController.moderateReflection);

module.exports = router;
