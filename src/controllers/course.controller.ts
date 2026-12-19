import { Request, Response, NextFunction } from 'express';
import { courseService } from '../services/course.service';
import { activityLogService } from '../services/activity-log.service';

export class CourseController {
  async getPublished(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await courseService.getPublishedCourses(req.query as any);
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

  async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await courseService.getAllCourses(req.query as any);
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
      const course = await courseService.getCourseById(req.params.id);
      res.status(200).json({
        success: true,
        data: course,
      });
    } catch (error) {
      next(error);
    }
  }

  async getBySlug(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const course = await courseService.getCourseBySlug(req.params.slug);
      res.status(200).json({
        success: true,
        data: course,
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const course = await courseService.createCourse(req.body);
      await activityLogService.recordFromRequest(req, {
        action: 'create',
        entityType: 'course',
        entityId: course.id,
        summary: `Created course: ${course.title}`,
        metadata: { slug: course.slug, mode: course.mode, fee: course.fee, isPublished: course.isPublished },
      });

      res.status(201).json({
        success: true,
        message: 'Course created successfully',
        data: course,
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const course = await courseService.updateCourse(req.params.id, req.body);
      await activityLogService.recordFromRequest(req, {
        action: 'update',
        entityType: 'course',
        entityId: course.id,
        summary: `Updated course: ${course.title}`,
        metadata: {
          slug: course.slug,
          isPublished: course.isPublished,
          updatedFields: Object.keys(req.body || {}),
        },
      });

      res.status(200).json({
        success: true,
        message: 'Course updated successfully',
        data: course,
      });
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const existing = await courseService.getCourseById(req.params.id);
      await courseService.deleteCourse(req.params.id);
      await activityLogService.recordFromRequest(req, {
        action: 'delete',
        entityType: 'course',
        entityId: req.params.id,
        summary: `Deleted course: ${existing.title}`,
        metadata: { slug: existing.slug, title: existing.title },
      });

      res.status(200).json({
        success: true,
        message: 'Course deleted successfully',
      });
    } catch (error) {
      next(error);
    }
  }
}

export const courseController = new CourseController();
