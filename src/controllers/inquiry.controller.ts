import { Request, Response, NextFunction } from 'express';
import { inquiryService } from '../services/inquiry.service';
import { activityLogService } from '../services/activity-log.service';

export class InquiryController {
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const inquiry = await inquiryService.createInquiry(req.body);
      await activityLogService.recordFromRequest(req, {
        action: 'create',
        entityType: 'inquiry',
        entityId: inquiry.id,
        actorName: inquiry.name,
        actorEmail: inquiry.email,
        summary: `New ${inquiry.type} inquiry from ${inquiry.name}`,
        metadata: { type: inquiry.type, status: inquiry.status },
      });

      res.status(201).json({
        success: true,
        message: 'Inquiry received. The 2NOMADS team will get back to you soon.',
        data: inquiry,
      });
    } catch (error) {
      next(error);
    }
  }

  async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await inquiryService.getInquiries(req.query as any);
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
      const inquiry = await inquiryService.getInquiryById(req.params.id);
      res.status(200).json({
        success: true,
        data: inquiry,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const inquiry = await inquiryService.updateInquiryStatus(req.params.id, req.body);
      await activityLogService.recordFromRequest(req, {
        action: 'update',
        entityType: 'inquiry',
        entityId: inquiry.id,
        summary: `Updated inquiry (${inquiry.name}) status to ${inquiry.status}`,
        metadata: { status: inquiry.status, type: inquiry.type },
      });

      res.status(200).json({
        success: true,
        message: 'Inquiry status updated successfully',
        data: inquiry,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const inquiryController = new InquiryController();
