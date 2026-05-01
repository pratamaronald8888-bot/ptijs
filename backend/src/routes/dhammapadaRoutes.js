const express = require('express');
const dhammapadaController = require('../controllers/dhammapadaController');
const dhammapadaBookmarkController = require('../controllers/dhammapadaBookmarkController');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');

const router = express.Router();

router.get('/chapters', dhammapadaController.getChapters);
router.get('/search', dhammapadaController.searchVerses);
router.get('/chapters/:chapterNumber/verses', dhammapadaController.getVersesByChapter);
router.get('/verses/:verseNumber', dhammapadaController.getVerseDetail);
router.get('/daily', dhammapadaController.getDailyVerse);
router.get(
  '/my-bookmarks',
  authMiddleware,
  roleMiddleware(['admin', 'member']),
  dhammapadaBookmarkController.getMyBookmarks
);
router.get(
  '/verses/:verseNumber/bookmark',
  authMiddleware,
  roleMiddleware(['admin', 'member']),
  dhammapadaBookmarkController.getBookmarkState
);
router.post(
  '/verses/:verseNumber/bookmark',
  authMiddleware,
  roleMiddleware(['admin', 'member']),
  dhammapadaBookmarkController.createBookmark
);
router.delete(
  '/verses/:verseNumber/bookmark',
  authMiddleware,
  roleMiddleware(['admin', 'member']),
  dhammapadaBookmarkController.deleteBookmark
);

module.exports = router;
