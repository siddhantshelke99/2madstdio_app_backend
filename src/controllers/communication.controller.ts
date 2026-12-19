import { Request, Response, NextFunction } from 'express';
import { communicationService } from '../services/communication.service';
import { activityLogService } from '../services/activity-log.service';

export class CommunicationController {
  async send(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const senderName = req.admin?.name || '2NOMADS Admin';
      const result = await communicationService.sendManualCommunication(req.body, senderName);

      await activityLogService.recordFromRequest(req, {
        action: 'create',
        entityType: 'communication',
        entityId: req.body.recipientId,
        status: result.success ? 'success' : 'failed',
        summary: `Sent manual ${String(req.body.channel).toUpperCase()} message to ${req.body.recipientType} (${req.body.recipientId})`,
        metadata: {
          channel: req.body.channel,
          recipientType: req.body.recipientType,
          templateName: req.body.templateName,
          subject: req.body.subject || null,
          errorMessage: result.error || null,
        },
      });

      res.status(200).json({
        success: result.success,
        message: result.success
          ? `${req.body.channel.toUpperCase()} communication dispatched successfully`
          : `Failed to dispatch ${req.body.channel.toUpperCase()} communication`,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await communicationService.getLogs(req.query as any);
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

  async getActivityLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await activityLogService.getLogs(req.query as any);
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
}

export const communicationController = new CommunicationController();
