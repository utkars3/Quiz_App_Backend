const express = require('express');
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const { 
  createQuiz, getAllQuizzes, getQuiz, updateQuiz, deleteQuiz, 
  getQuizResults, getAllResults 
} = require('../controllers/quizController');

const router = express.Router();

// All routes require auth + admin
router.use(auth, admin);

router.route('/quizzes')
  .post(createQuiz)
  .get(getAllQuizzes);

router.route('/quizzes/:id')
  .get(getQuiz)
  .put(updateQuiz)
  .delete(deleteQuiz);

router.get('/quizzes/:id/results', getQuizResults);
router.get('/results', getAllResults);

module.exports = router;
