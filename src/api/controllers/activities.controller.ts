import { Request, Response } from 'express';
import * as activityService from '../../services/activities.service';

export async function createActivityController(req: Request, res: Response) {
  try {
    const { userId, type, metadata, date, role } = req.body;

    if (!userId || !type || !role) {
      return res.status(400).json({ error: 'Missing required fields: userId, type, role' });
    }

    if (type === 'click' && !metadata?.jobId) {
      return res
        .status(400)
        .json({ error: 'Missing required field: metadata.jobId for click type' });
    }

    const result = await activityService.createActivity({
      userId,
      type,
      metadata: metadata || {},
      date,
      role,
    });

    const message = result.isUpdate ? 'Click count updated' : 'Activity created';

    res.status(200).json({
      message,
      activity: result.activity,
      isUpdate: result.isUpdate,
    });
  } catch (error) {
    console.log('Error creating Activity:', error);
    res.status(500).json({ error: 'Error creating Activity' });
  }
}

export async function getActivities(req: Request, res: Response) {
  try {
    const { type, userId, role, page = 1, pageSize = 10 } = req.query;

    // Si hay filtros, usar getAppointmentActivities, sino usar getActivities
    if (type || userId || role) {
      const filters: any = {};

      if (type) filters.type = type as string;
      if (userId) filters.userId = userId as string;
      if (role) filters.role = role as string;

      filters.page = parseInt(page as string, 10) || 1;
      filters.pageSize = parseInt(pageSize as string, 10) || 10;

      const result = await activityService.getAppointmentActivities(filters);

      res.status(200).json({
        success: true,
        data: result.activities,
        pagination: {
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
          totalPages: result.totalPages,
        },
      });
    } else {
      // Sin filtros - devolver todas las actividades
      const activities = await activityService.getActivities();
      res.status(200).json(activities);
    }
  } catch (error) {
    console.log('Error getting Activities:', error);
    res.status(500).json({ error: 'Error getting Activities' });
  }
}

// TELEMETRIA CITAS - HU11: Consultar citas agendadas
export async function getBookedAppointments(req: Request, res: Response) {
  try {
    const {
      startDate,
      endDate,
      fixerId,
      requesterId,
      page = 1,
      pageSize = 10,
    } = req.query;

    // TELEMETRIA CITAS - Preparar filtros para citas agendadas
    const filters: any = {
      type: 'appointment_booked'
    };

    if (startDate) filters.startDate = new Date(startDate as string);
    if (endDate) filters.endDate = new Date(endDate as string);
    if (fixerId) filters.fixerId = fixerId as string;
    if (requesterId) filters.requesterId = requesterId as string;

    filters.page = parseInt(page as string, 10) || 1;
    filters.pageSize = parseInt(pageSize as string, 10) || 10;

    // TELEMETRIA CITAS - Consultar actividades de citas agendadas
    const result = await activityService.getAppointmentActivities(filters);

    res.status(200).json({
      success: true,
      data: result.activities,
      pagination: {
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      },
    });
  } catch (error) {
    console.log('Error getting booked appointments:', error);
    res.status(500).json({
      success: false,
      error: 'Error retrieving booked appointments'
    });
  }
}

// TELEMETRIA CITAS - HU12: Consultar citas canceladas
export async function getCancelledAppointments(req: Request, res: Response) {
  try {
    const {
      startDate,
      endDate,
      cancelStartDate,
      cancelEndDate,
      fixerId,
      requesterId,
      cancelledBy,
      page = 1,
      pageSize = 10,
    } = req.query;

    // TELEMETRIA CITAS - Preparar filtros
    const filters: any = {};

    if (startDate) filters.startDate = new Date(startDate as string);
    if (endDate) filters.endDate = new Date(endDate as string);
    if (cancelStartDate) filters.cancelStartDate = new Date(cancelStartDate as string);
    if (cancelEndDate) filters.cancelEndDate = new Date(cancelEndDate as string);
    if (fixerId) filters.fixerId = fixerId as string;
    if (requesterId) filters.requesterId = requesterId as string;
    if (cancelledBy) filters.cancelledBy = cancelledBy as 'fixer' | 'requester';

    filters.page = parseInt(page as string, 10) || 1;
    filters.pageSize = parseInt(pageSize as string, 10) || 10;

    // TELEMETRIA CITAS - Consultar actividades de citas canceladas
    const result = await activityService.getAppointmentActivities(filters);

    res.status(200).json({
      success: true,
      data: result.activities,
      pagination: {
        total: result.total,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
      },
    });
  } catch (error) {
    console.log('Error getting cancelled appointments:', error);
    res.status(500).json({
      success: false,
      error: 'Error retrieving cancelled appointments'
    });
  }
}

// TELEMETRIA CITAS - ENDPOINT TEMPORAL: Migración manual de datos históricos
// TODO: Remover en producción - ejecutar UNA SOLA VEZ
export async function migrateAppointments(req: Request, res: Response) {
  try {
    const { migrateHistoricalAppointments } = await import('../../services/jobs-status-collector.service');
    await migrateHistoricalAppointments();
    res.json({
      success: true,
      message: 'Historical appointments migrated successfully'
    });
  } catch (error) {
    console.error('Error in migration endpoint:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message
    });
  }
}

// TELEMETRIA CITAS - ENDPOINT TEMPORAL: Sincronización manual forzada
// TODO: Remover en producción - útil para testing y QA
export async function syncAppointments(req: Request, res: Response) {
  try {
    const { collectAppointmentStatus } = await import('../../services/jobs-status-collector.service');
    await collectAppointmentStatus();
    res.json({
      success: true,
      message: 'Appointment sync completed successfully'
    });
  } catch (error) {
    console.error('Error in sync endpoint:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message
    });
  }
}

// TEMPORAL: Crear usuarios de prueba para testing
// TODO: Remover en producción
export async function createTestUsers(req: Request, res: Response) {
  try {
    const mongoose = (await import('mongoose')).default;

    // Crear usuarios de prueba
    const users = [
      {
        _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439011'),
        name: 'Test Fixer',
        email: 'fixer@test.com',
        passwordHash: 'test',
        role: 'fixer',
        fixerProfile: { ci: '12345678' }
      },
      {
        _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439015'),
        name: 'Test Requester',
        email: 'requester@test.com',
        passwordHash: 'test',
        role: 'requester'
      }
    ];

    const db = mongoose.connection.db;
    await db.collection('users').insertMany(users);

    // Crear job de prueba
    await db.collection('jobs').insertOne({
      _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439016'),
      title: 'Test Job'
    });

    res.json({
      success: true,
      message: 'Test users and job created successfully',
      users: users.map(u => ({ id: u._id.toString(), name: u.name, role: u.role })),
      job: '507f1f77bcf86cd799439016'
    });
  } catch (error) {
    console.error('Error creating test users:', error);
    res.status(500).json({
      success: false,
      error: (error as Error).message
    });
  }
}
