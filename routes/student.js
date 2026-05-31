const express = require('express');
const auth = require('../middleware/auth');
const { 
  getAvailableQuizzes, getUpcomingQuizzes, startQuiz, 
  submitQuiz, getMyResults, getResultDetail 
} = require('../controllers/studentController');

const router = express.Router();

// All routes require auth
router.use(auth);

router.get('/quizzes', getAvailableQuizzes);
router.get('/quizzes/upcoming', getUpcomingQuizzes);
router.post('/quizzes/:id/start', startQuiz);
router.post('/quizzes/:id/submit', submitQuiz);
router.get('/results', getMyResults);
router.get('/results/:id', getResultDetail);

module.exports = router;
