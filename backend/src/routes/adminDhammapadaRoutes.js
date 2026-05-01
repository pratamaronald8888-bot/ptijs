const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const adminDhammapadaController = require('../controllers/adminDhammapadaController');

const router = express.Router();

router.use(authMiddleware, roleMiddleware(['admin']));

router.get('/library', adminDhammapadaController.getLibrary);
router.get('/posts/:id', adminDhammapadaController.getPostById);
router.post('/posts', adminDhammapadaController.createPost);
router.put('/posts/:id', adminDhammapadaController.updatePost);
router.post('/schedule', adminDhammapadaController.schedulePost);

module.exports = router;
