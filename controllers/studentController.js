const Quiz = require('../models/Quiz');
const Submission = require('../models/Submission');
const { shuffleArray } = require('../utils/helpers');

// @desc    Get available quizzes for student
// @route   GET /api/student/quizzes
exports.getAvailableQuizzes = async (req, res) => {
  try {
    const now = new Date();
    const quizzes = await Quiz.find({
      isActive: true,
      startTime: { $lte: now },
      endTime: { $gte: now }
    }).select('title description category duration startTime endTime totalMarks passingMarks');

    // Check which quizzes the student has already attempted
    const submissions = await Submission.find({
      student: req.user._id,
      quiz: { $in: quizzes.map(q => q._id) }
    }).select('quiz status');

    const submissionMap = {};
    submissions.forEach(s => { submissionMap[s.quiz.toString()] = s.status; });

    const quizzesWithStatus = quizzes.map(q => ({
      ...q.toObject(),
      attemptStatus: submissionMap[q._id.toString()] || 'not-started'
    }));

    res.json({ success: true, quizzes: quizzesWithStatus });
  } catch (error) {
    console.error('Get available quizzes error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch quizzes.' });
  }
};

// @desc    Get upcoming quizzes for student
// @route   GET /api/student/quizzes/upcoming
exports.getUpcomingQuizzes = async (req, res) => {
  try {
    const now = new Date();
    const quizzes = await Quiz.find({
      isActive: true,
      startTime: { $gt: now }
    }).select('title description category duration startTime endTime totalMarks')
      .sort({ startTime: 1 });

    res.json({ success: true, quizzes });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch upcoming quizzes.' });
  }
};

// @desc    Start a quiz
// @route   POST /api/student/quizzes/:id/start
exports.startQuiz = async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id);
    if (!quiz) {
      return res.status(404).json({ success: false, message: 'Quiz not found.' });
    }

    // Check if quiz is active and within time window
    const now = new Date();
    if (!quiz.isActive) {
      return res.status(400).json({ success: false, message: 'This quiz is not active.' });
    }
    if (now < quiz.startTime) {
      return res.status(400).json({ success: false, message: 'This quiz has not started yet.' });
    }
    if (now > quiz.endTime) {
      return res.status(400).json({ success: false, message: 'This quiz has ended.' });
    }

    // Check for existing submission
    let submission = await Submission.findOne({
      student: req.user._id,
      quiz: quiz._id
    });

    if (submission) {
      if (submission.status === 'submitted' || submission.status === 'auto-submitted') {
        return res.status(400).json({ success: false, message: 'You have already completed this quiz.' });
      }
      // Resume in-progress quiz — check if time has expired
      const elapsed = (now - submission.startedAt) / 1000;
      if (elapsed > quiz.duration * 60) {
        submission.status = 'auto-submitted';
        submission.submittedAt = new Date(submission.startedAt.getTime() + quiz.duration * 60 * 1000);
        submission.timeTaken = quiz.duration * 60;
        await submission.save();
        return res.status(400).json({ success: false, message: 'Your time for this quiz has expired.' });
      }
    } else {
      submission = await Submission.create({
        student: req.user._id,
        quiz: quiz._id,
        startedAt: now,
        totalMarks: quiz.totalMarks
      });
    }

    // Prepare questions (without correct answers!)
    let questions = quiz.questions.map(q => ({
      _id: q._id,
      questionText: q.questionText,
      type: q.type,
      options: q.options.map(o => ({ _id: o._id, text: o.text })),
      marks: q.marks
    }));

    if (quiz.shuffleQuestions) {
      questions = shuffleArray(questions);
    }

    const timeRemaining = Math.max(0, quiz.duration * 60 - Math.floor((now - submission.startedAt) / 1000));

    res.json({
      success: true,
      quiz: {
        _id: quiz._id,
        title: quiz.title,
        description: quiz.description,
        duration: quiz.duration,
        totalMarks: quiz.totalMarks,
        questions
      },
      submission: {
        _id: submission._id,
        startedAt: submission.startedAt,
        answers: submission.answers
      },
      timeRemaining
    });
  } catch (error) {
    console.error('Start quiz error:', error);
    res.status(500).json({ success: false, message: 'Failed to start quiz.' });
  }
};

// @desc    Submit quiz
// @route   POST /api/student/quizzes/:id/submit
exports.submitQuiz = async (req, res) => {
  try {
    const { answers, tabSwitchCount } = req.body;
    const quiz = await Quiz.findById(req.params.id);
    if (!quiz) {
      return res.status(404).json({ success: false, message: 'Quiz not found.' });
    }

    const submission = await Submission.findOne({
      student: req.user._id,
      quiz: quiz._id
    });

    if (!submission) {
      return res.status(400).json({ success: false, message: 'No active attempt found.' });
    }

    if (submission.status !== 'in-progress') {
      return res.status(400).json({ success: false, message: 'Quiz already submitted.' });
    }

    // Server-side time check
    const now = new Date();
    const elapsed = (now - submission.startedAt) / 1000;
    const isAutoSubmit = elapsed > (quiz.duration * 60) + 10; // 10s grace

    // Grade answers
    let totalScore = 0;
    const gradedAnswers = (answers || []).map(answer => {
      const question = quiz.questions.id(answer.questionId);
      if (!question) return { ...answer, isCorrect: false, marksAwarded: 0 };

      const correctOptionIds = question.options
        .filter(o => o.isCorrect)
        .map(o => o._id.toString());
      
      const selectedIds = (answer.selectedOptions || []).map(idx => {
        const opt = question.options[idx];
        return opt ? opt._id.toString() : null;
      }).filter(Boolean);

      let isCorrect = false;
      if (question.type === 'mcq') {
        isCorrect = selectedIds.length === 1 && correctOptionIds.includes(selectedIds[0]);
      } else {
        isCorrect = selectedIds.length === correctOptionIds.length && 
                    selectedIds.every(id => correctOptionIds.includes(id));
      }

      const marksAwarded = isCorrect ? question.marks : 0;
      totalScore += marksAwarded;

      return {
        questionId: answer.questionId,
        selectedOptions: answer.selectedOptions || [],
        isCorrect,
        marksAwarded
      };
    });

    submission.answers = gradedAnswers;
    submission.totalScore = totalScore;
    submission.totalMarks = quiz.totalMarks;
    submission.percentage = quiz.totalMarks > 0 ? Math.round((totalScore / quiz.totalMarks) * 100) : 0;
    submission.passed = totalScore >= (quiz.passingMarks || 0);
    submission.submittedAt = now;
    submission.timeTaken = Math.min(Math.floor(elapsed), quiz.duration * 60);
    submission.status = isAutoSubmit ? 'auto-submitted' : 'submitted';
    submission.tabSwitchCount = tabSwitchCount || 0;

    await submission.save();

    res.json({
      success: true,
      message: 'Quiz submitted successfully!',
      result: {
        totalScore: submission.totalScore,
        totalMarks: submission.totalMarks,
        percentage: submission.percentage,
        passed: submission.passed,
        timeTaken: submission.timeTaken
      }
    });
  } catch (error) {
    console.error('Submit quiz error:', error);
    res.status(500).json({ success: false, message: 'Failed to submit quiz.' });
  }
};

// @desc    Get student's results
// @route   GET /api/student/results
exports.getMyResults = async (req, res) => {
  try {
    const submissions = await Submission.find({
      student: req.user._id,
      status: { $in: ['submitted', 'auto-submitted'] }
    })
    .populate('quiz', 'title category totalMarks passingMarks')
    .sort({ submittedAt: -1 });

    res.json({ success: true, submissions });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch results.' });
  }
};

// @desc    Get detailed result
// @route   GET /api/student/results/:id
exports.getResultDetail = async (req, res) => {
  try {
    const submission = await Submission.findOne({
      _id: req.params.id,
      student: req.user._id
    }).populate('quiz');

    if (!submission) {
      return res.status(404).json({ success: false, message: 'Result not found.' });
    }

    if (submission.status === 'in-progress') {
      return res.status(400).json({ success: false, message: 'Quiz not yet submitted.' });
    }

    // Only show correct answers if quiz end time has passed
    const now = new Date();
    const showAnswers = submission.quiz.endTime < now;

    const result = {
      _id: submission._id,
      quiz: {
        title: submission.quiz.title,
        category: submission.quiz.category,
        totalMarks: submission.quiz.totalMarks,
        passingMarks: submission.quiz.passingMarks
      },
      totalScore: submission.totalScore,
      totalMarks: submission.totalMarks,
      percentage: submission.percentage,
      passed: submission.passed,
      timeTaken: submission.timeTaken,
      submittedAt: submission.submittedAt,
      status: submission.status,
      tabSwitchCount: submission.tabSwitchCount,
      answers: submission.answers.map((a, idx) => {
        const question = submission.quiz.questions.id(a.questionId);
        const answer = {
          questionText: question ? question.questionText : 'Question not found',
          type: question ? question.type : 'mcq',
          selectedOptions: a.selectedOptions,
          options: question ? question.options.map(o => ({ text: o.text })) : [],
          isCorrect: a.isCorrect,
          marksAwarded: a.marksAwarded,
          marks: question ? question.marks : 0
        };
        if (showAnswers && question) {
          answer.correctOptions = question.options.map((o, i) => o.isCorrect ? i : -1).filter(i => i >= 0);
          answer.explanation = question.explanation;
        }
        return answer;
      })
    };

    res.json({ success: true, result, showAnswers });
  } catch (error) {
    console.error('Get result detail error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch result.' });
  }
};
