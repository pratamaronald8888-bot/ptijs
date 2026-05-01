const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const dhammapadaInteractionController = require('../controllers/dhammapadaInteractionController');

const router = express.Router();

router.get(
  '/my-reflections',
  authMiddleware,
  roleMiddleware(['admin', 'member']),
  dhammapadaInteractionController.getMyReflectionJournal
);

router.get('/posts/:postId/comments', dhammapadaInteractionController.getComments);
router.post(
  '/posts/:postId/comments',
  authMiddleware,
  roleMiddleware(['admin', 'member']),
  dhammapadaInteractionController.createComment
);

router.get('/posts/:postId/reflections', dhammapadaInteractionController.getPublicReflections);
router.get(
  '/posts/:postId/reflections/me',
  authMiddleware,
  roleMiddleware(['admin', 'member']),
  dhammapadaInteractionController.getMyReflections
);
router.post(
  '/posts/:postId/reflections',
  authMiddleware,
  roleMiddleware(['admin', 'member']),
  dhammapadaInteractionController.createReflection
);

module.exports = router;
