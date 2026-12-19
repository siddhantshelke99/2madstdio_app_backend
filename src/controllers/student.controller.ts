import { Request, Response, NextFunction } from 'express';
import { studentService } from '../services/student.service';
import { activityLogService } from '../services/activity-log.service';

export class StudentController {
  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const student = await studentService.registerStudent(req.body);
      await activityLogService.recordFromRequest(req, {
        action: 'create',
        entityType: 'student',
        entityId: student.id,
        actorName: student.fullName,
        actorEmail: student.email,
        summary: `New student registration: ${student.fullName}`,
        metadata: { courseId: student.courseId, status: student.status },
      });

      res.status(201).json({
        success: true,
        message: 'Registration submitted successfully. The 2NOMADS team will get in touch shortly.',
        data: student,
      });
    } catch (error) {
      next(error);
    }
  }

  async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await studentService.getStudents(req.query as any);
      res.status(200).json({
        success: true,
        data: result.data,
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const student = await studentService.getStudentById(req.params.id);
      res.status(200).json({
        success: true,
        data: student,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const student = await studentService.updateStudentStatus(req.params.id, req.body);
      await activityLogService.recordFromRequest(req, {
        action: 'update',
        entityType: 'student',
        entityId: student.id,
        summary: `Updated student (${student.fullName}) status to ${student.status}`,
        metadata: {
          status: student.status,
          notesUpdated: req.body?.notes !== undefined,
        },
      });

      res.status(200).json({
        success: true,
        message: 'Student status updated successfully',
        data: student,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const studentController = new StudentController();
