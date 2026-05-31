const Quiz = require('../models/Quiz');
const Submission = require('../models/Submission');

// @desc    Create a new quiz
// @route   POST /api/admin/quizzes
exports.createQuiz = async (req, res) => {
  try {
    const { title, description, category, duration, startTime, endTime, passingMarks, shuffleQuestions, questions } = req.body;

    if (!title || !duration || !startTime || !endTime || !questions || questions.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Title, duration, start time, end time, and at least one question are required.'
      });
    }

    // Validate each question has at least one correct answer
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.questionText || !q.options || q.options.length < 2) {
        return res.status(400).json({
          success: false,
          message: `Question ${i + 1}: Must have text and at least 2 options.`
        });
      }
      const hasCorrect = q.options.some(opt => opt.isCorrect);
      if (!hasCorrect) {
        return res.status(400).json({
          success: false,
          message: `Question ${i + 1}: Must have at least one correct answer.`
        });
      }
    }

    const quiz = await Quiz.create({
      title,
      description: description || '',
      category: category || 'General',
      duration,
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      passingMarks: passingMarks || 0,
      shuffleQuestions: shuffleQuestions !== false,
      questions,
      createdBy: req.user._id
    });

    res.status(201).json({ success: true, quiz });
  } catch (error) {
    console.error('Create quiz error:', error);
    res.status(500).json({ success: false, message: 'Failed to create quiz.' });
  }
};

// @desc    Get all quizzes (admin)
// @route   GET /api/admin/quizzes
exports.getAllQuizzes = async (req, res) => {
  try {
    const quizzes = await Quiz.find()
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 });

    // Add submission count for each quiz
    const quizzesWithStats = await Promise.all(
      quizzes.map(async (quiz) => {
        const submissionCount = await Submission.countDocuments({ 
          quiz: quiz._id,
          status: { $in: ['submitted', 'auto-submitted'] }
        });
        return {
          ...quiz.toObject(),
          submissionCount
        };
      })
    );

    res.json({ success: true, quizzes: quizzesWithStats });
  } catch (error) {
    console.error('Get quizzes error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch quizzes.' });
  }
};

// @desc    Get single quiz (admin)
// @route   GET /api/admin/quizzes/:id
exports.getQuiz = async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id)
      .populate('createdBy', 'name email');

    if (!quiz) {
      return res.status(404).json({ success: false, message: 'Quiz not found.' });
    }

    res.json({ success: true, quiz });
  } catch (error) {
    console.error('Get quiz error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch quiz.' });
  }
};

// @desc    Update quiz
// @route   PUT /api/admin/quizzes/:id
exports.updateQuiz = async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id);

    if (!quiz) {
      return res.status(404).json({ success: false, message: 'Quiz not found.' });
    }

    // Check if quiz has submissions - prevent editing questions
    const hasSubmissions = await Submission.exists({ quiz: quiz._id });
    if (hasSubmissions && req.body.questions) {
      return res.status(400).json({
        success: false,
        message: 'Cannot modify questions after students have submitted. You can only update title, description, timing, and status.'
      });
    }

    const allowedFields = ['title', 'description', 'category', 'duration', 'startTime', 'endTime', 
                          'passingMarks', 'shuffleQuestions', 'isActive'];
    if (!hasSubmissions) allowedFields.push('questions');

    Object.keys(req.body).forEach(key => {
      if (allowedFields.includes(key)) {
        quiz[key] = req.body[key];
      }
    });

    await quiz.save();
    res.json({ success: true, quiz });
  } catch (error) {
    console.error('Update quiz error:', error);
    res.status(500).json({ success: false, message: 'Failed to update quiz.' });
  }
};

// @desc    Delete quiz
// @route   DELETE /api/admin/quizzes/:id
exports.deleteQuiz = async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id);

    if (!quiz) {
      return res.status(404).json({ success: false, message: 'Quiz not found.' });
    }

    // Delete associated submissions
    await Submission.deleteMany({ quiz: quiz._id });
    await Quiz.findByIdAndDelete(req.params.id);

    res.json({ success: true, message: 'Quiz and associated submissions deleted.' });
  } catch (error) {
    console.error('Delete quiz error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete quiz.' });
  }
};

// @desc    Get results for a quiz
// @route   GET /api/admin/quizzes/:id/results
exports.getQuizResults = async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id);
    if (!quiz) {
      return res.status(404).json({ success: false, message: 'Quiz not found.' });
    }

    const submissions = await Submission.find({ 
      quiz: req.params.id,
      status: { $in: ['submitted', 'auto-submitted'] }
    })
    .populate('student', 'name email')
    .sort({ totalScore: -1 });

    res.json({ success: true, quiz: { title: quiz.title, totalMarks: quiz.totalMarks }, submissions });
  } catch (error) {
    console.error('Get quiz results error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch results.' });
  }
};

// @desc    Get all results
// @route   GET /api/admin/results
exports.getAllResults = async (req, res) => {
  try {
    const submissions = await Submission.find({
      status: { $in: ['submitted', 'auto-submitted'] }
    })
    .populate('student', 'name email')
    .populate('quiz', 'title totalMarks category')
    .sort({ submittedAt: -1 });

    res.json({ success: true, submissions });
  } catch (error) {
    console.error('Get all results error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch results.' });
  }
};
