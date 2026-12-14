import { Router } from 'express';
import { studentController } from '../controllers/student.controller';
import { validateBody } from '../middlewares/validation.middleware';
import { publicSubmissionRateLimiter } from '../middlewares/rate-limit.middleware';
import { registerStudentSchema } from '../validations/student.validation';

const router = Router();

// Public registration endpoint (rate-limited against form spam)
router.post('/register', publicSubmissionRateLimiter, validateBody(registerStudentSchema), (req, res, next) => {
  studentController.register(req, res, next);
});

export const studentRoutes = router;
