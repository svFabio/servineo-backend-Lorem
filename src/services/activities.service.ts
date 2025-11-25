import { Types } from 'mongoose';
import { Activity, ActivityDoc } from '../models/activities.model';

function getAdjustedDate(date?: Date): Date {
  const now = date || new Date();
  const offset = -4;
  return new Date(now.getTime() + offset * 60 * 60 * 1000);
}

async function findExistingClick(
  userId: Types.ObjectId | string,
  jobId: string | Types.ObjectId,
): Promise<ActivityDoc | null> {
  const userIdObj = typeof userId === 'string' ? new Types.ObjectId(userId) : userId;
  const jobIdString = typeof jobId === 'string' ? jobId : jobId.toString();

  const existingClick = await Activity.findOne({
    userId: userIdObj,
    type: 'click',
    $expr: {
      $eq: [{ $toString: '$metadata.jobId' }, jobIdString],
    },
  })
    .lean()
    .exec();

  return existingClick ? (existingClick as unknown as ActivityDoc) : null;
}

async function updateClickCount(
  activityId: Types.ObjectId,
  existingMetadata: any,
  newMetadata: any,
): Promise<ActivityDoc> {
  const currentClickCount = existingMetadata?.clickCount || 0;
  const newClickCount = currentClickCount + 1;
  const newTimestamp = getAdjustedDate();

  const updatedMetadata = {
    ...existingMetadata,
    ...newMetadata,
    jobId: existingMetadata.jobId || newMetadata.jobId,
    clickCount: newClickCount,
  };

  if (updatedMetadata.jobId && typeof updatedMetadata.jobId !== 'string') {
    updatedMetadata.jobId = updatedMetadata.jobId.toString();
  }

  const updatedActivity = await Activity.findByIdAndUpdate(
    activityId,
    {
      $set: {
        timestamp: newTimestamp,
        metadata: updatedMetadata,
      },
    },
    { new: true, lean: true },
  ).exec();

  if (!updatedActivity) {
    throw new Error('Failed to update activity');
  }

  return updatedActivity as unknown as ActivityDoc;
}

async function createNewActivity(activityData: {
  userId: Types.ObjectId | string;
  date?: Date;
  role: 'visitor' | 'requester' | 'fixer';
  type: 'login' | 'search' | 'click' | 'review' | 'session_start' | 'session_end' | 'appointment_booked' | 'appointment_cancelled';
  metadata: any;
}): Promise<ActivityDoc> {
  const userIdObj =
    typeof activityData.userId === 'string'
      ? new Types.ObjectId(activityData.userId)
      : activityData.userId;

  const timestamp = getAdjustedDate();
  const date = activityData.date ? getAdjustedDate(new Date(activityData.date)) : getAdjustedDate();

  const normalizedMetadata = { ...activityData.metadata };
  if (normalizedMetadata.jobId) {
    normalizedMetadata.jobId =
      typeof normalizedMetadata.jobId === 'string'
        ? normalizedMetadata.jobId
        : normalizedMetadata.jobId.toString();
  }

  const newActivity = new Activity({
    userId: userIdObj,
    date,
    role: activityData.role,
    type: activityData.type,
    metadata: {
      ...normalizedMetadata,
      clickCount:
        activityData.type === 'click' && normalizedMetadata.jobId
          ? 1
          : normalizedMetadata.clickCount || 0,
    },
    timestamp,
  });

  const savedActivity = await newActivity.save();
  return savedActivity.toObject() as ActivityDoc;
}

export async function createActivity(activityData: {
  userId: Types.ObjectId | string;
  date?: Date;
  role: 'visitor' | 'requester' | 'fixer';
  type: 'login' | 'search' | 'click' | 'review' | 'session_start' | 'session_end' | 'appointment_booked' | 'appointment_cancelled';
  metadata: any;
}): Promise<{ activity: ActivityDoc; isUpdate: boolean }> {
  if (activityData.type === 'click' && activityData.metadata?.jobId) {
    const userIdObj =
      typeof activityData.userId === 'string'
        ? new Types.ObjectId(activityData.userId)
        : activityData.userId;

    const jobId =
      typeof activityData.metadata.jobId === 'string'
        ? activityData.metadata.jobId
        : activityData.metadata.jobId.toString();

    const existingClick = await findExistingClick(userIdObj, jobId);

    if (existingClick) {
      const updatedActivity = await updateClickCount(
        existingClick._id,
        existingClick.metadata,
        activityData.metadata,
      );

      return {
        activity: updatedActivity,
        isUpdate: true,
      };
    }
  }

  const newActivity = await createNewActivity(activityData);

  return {
    activity: newActivity,
    isUpdate: false,
  };
}

export async function getActivities(): Promise<ActivityDoc[]> {
  const activities = await Activity.find({}).lean().exec();
  return activities as unknown as ActivityDoc[];
}

// TELEMETRIA CITAS - HU11: Registro automático de citas agendadas
export async function logAppointmentBooked(appointmentData: {
  appointmentId: string | Types.ObjectId;
  fixerId: string | Types.ObjectId;
  requesterId: string | Types.ObjectId;
  jobId: string | Types.ObjectId;
  appointmentDate: Date;
  startTime: string;
}): Promise<void> {
  try {
    // TELEMETRIA CITAS - Verificar si ya existe para prevenir duplicados
    const existingActivity = await Activity.findOne({
      type: 'appointment_booked',
      'metadata.appointmentId': appointmentData.appointmentId.toString(),
    });

    if (existingActivity) {
      console.log(`Appointment activity already exists for appointment ${appointmentData.appointmentId}`);
      return;
    }

    // TELEMETRIA CITAS - Crear actividad para cita agendada
    await createActivity({
      userId: appointmentData.requesterId, // Usuario que agenda la cita
      role: 'requester',
      type: 'appointment_booked',
      date: appointmentData.appointmentDate,
      metadata: {
        appointmentId: appointmentData.appointmentId.toString(),
        fixerId: appointmentData.fixerId.toString(),
        requesterId: appointmentData.requesterId.toString(),
        jobId: appointmentData.jobId.toString(),
        appointmentDate: appointmentData.appointmentDate,
        startTime: appointmentData.startTime,
      },
    });

    console.log(`Appointment booked activity logged for appointment ${appointmentData.appointmentId}`);
  } catch (error) {
    console.error('Error logging appointment booked activity:', (error as Error).message);
    // TELEMETRIA CITAS - No fallar silenciosamente, pero no detener el flujo principal
  }
}

// TELEMETRIA CITAS - HU12: Registro de citas canceladas
export async function logAppointmentCancelled(appointmentData: {
  appointmentId: string | Types.ObjectId;
  fixerId: string | Types.ObjectId;
  requesterId: string | Types.ObjectId;
  jobId: string | Types.ObjectId;
  appointmentDate: Date;
  startTime: string;
  cancelledBy?: 'fixer' | 'requester';
  cancellationReason?: string;
}): Promise<void> {
  try {
    // TELEMETRIA CITAS - Verificar si ya existe actividad cancelada
    const existingActivity = await Activity.findOne({
      type: 'appointment_cancelled',
      'metadata.appointmentId': appointmentData.appointmentId.toString(),
    });

    if (existingActivity) {
      console.log(`Appointment cancelled activity already exists for appointment ${appointmentData.appointmentId}`);
      return;
    }

    // TELEMETRIA CITAS - Crear actividad para cita cancelada
    await createActivity({
      userId: appointmentData.requesterId, // Usuario que canceló (default requester)
      role: 'requester',
      type: 'appointment_cancelled',
      date: appointmentData.appointmentDate,
      metadata: {
        appointmentId: appointmentData.appointmentId.toString(),
        fixerId: appointmentData.fixerId.toString(),
        requesterId: appointmentData.requesterId.toString(),
        jobId: appointmentData.jobId.toString(),
        appointmentDate: appointmentData.appointmentDate,
        startTime: appointmentData.startTime,
        cancelledBy: appointmentData.cancelledBy || 'requester',
        cancellationReason: appointmentData.cancellationReason || 'Cancelled via system',
        cancelledAt: getAdjustedDate(),
      },
    });

    console.log(`Appointment cancelled activity logged for appointment ${appointmentData.appointmentId}`);
  } catch (error) {
    console.error('Error logging appointment cancelled activity:', (error as Error).message);
    // TELEMETRIA CITAS - No fallar silenciosamente
  }
}

// TELEMETRIA CITAS - HU12: Consultar citas canceladas con filtros
export async function getAppointmentActivities(filters: {
  type?: 'appointment_booked' | 'appointment_cancelled';
  startDate?: Date;
  endDate?: Date;
  cancelStartDate?: Date;
  cancelEndDate?: Date;
  fixerId?: string;
  requesterId?: string;
  cancelledBy?: 'fixer' | 'requester';
  page?: number;
  pageSize?: number;
}): Promise<{ activities: ActivityDoc[]; total: number; page: number; pageSize: number; totalPages: number }> {
  try {
    const query: any = {};

    // TELEMETRIA CITAS - Filtro por tipo
    if (filters.type) {
      query.type = filters.type;
    } else {
      // Por defecto buscar solo canceladas para HU12
      query.type = 'appointment_cancelled';
    }

    // TELEMETRIA CITAS - HU12-CA5: Filtros de fecha para citas canceladas
    // Para citas canceladas, filtrar por timestamp (cuando se creó la actividad de cancelación)
    if (filters.startDate || filters.endDate) {
      if (filters.type === 'appointment_cancelled') {
        // Para canceladas: filtrar por timestamp (cuando se canceló)
        query.timestamp = {};
        if (filters.startDate) query.timestamp.$gte = filters.startDate;
        if (filters.endDate) query.timestamp.$lte = filters.endDate;
      } else {
        // Para agendadas: filtrar por fecha de la cita
        query['metadata.appointmentDate'] = {};
        if (filters.startDate) query['metadata.appointmentDate'].$gte = filters.startDate;
        if (filters.endDate) query['metadata.appointmentDate'].$lte = filters.endDate;
      }
    }

    // TELEMETRIA CITAS - Filtros de fecha de cancelación
    if (filters.cancelStartDate || filters.cancelEndDate) {
      query['metadata.cancelledAt'] = {};
      if (filters.cancelStartDate) query['metadata.cancelledAt'].$gte = filters.cancelStartDate;
      if (filters.cancelEndDate) query['metadata.cancelledAt'].$lte = filters.cancelEndDate;
    }

    // TELEMETRIA CITAS - Filtros por usuarios
    if (filters.fixerId) query['metadata.fixerId'] = filters.fixerId;
    if (filters.requesterId) query['metadata.requesterId'] = filters.requesterId;
    if (filters.cancelledBy) query['metadata.cancelledBy'] = filters.cancelledBy;

    // TELEMETRIA CITAS - Paginación
    const page = filters.page || 1;
    const pageSize = filters.pageSize || 10;
    const skip = (page - 1) * pageSize;

    // TELEMETRIA CITAS - Ejecutar consulta con ordenamiento correcto
    const sortField = filters.type === 'appointment_cancelled' ? 'timestamp' : 'metadata.appointmentDate';
    const [activities, total] = await Promise.all([
      Activity.find(query)
        .sort({ [sortField]: -1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),
      Activity.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / pageSize);

    return {
      activities: activities as unknown as ActivityDoc[],
      total,
      page,
      pageSize,
      totalPages,
    };
  } catch (error) {
    console.error('Error getting appointment activities:', (error as Error).message);
    throw error;
  }
}

// TELEMETRIA CITAS - Función de testing manual
export async function testAppointmentActivities(): Promise<void> {
  try {
    console.log('🧪 Testing appointment activities...');

    // Test 1: Log appointment booked
    console.log('Test 1: Logging appointment booked...');
    await logAppointmentBooked({
      appointmentId: 'test-appointment-1',
      fixerId: 'test-fixer-1',
      requesterId: 'test-requester-1',
      jobId: 'test-job-1',
      appointmentDate: new Date(),
      startTime: '10:00',
    });

    // Test 2: Log appointment cancelled
    console.log('Test 2: Logging appointment cancelled...');
    await logAppointmentCancelled({
      appointmentId: 'test-appointment-2',
      fixerId: 'test-fixer-1',
      requesterId: 'test-requester-1',
      jobId: 'test-job-1',
      appointmentDate: new Date(),
      startTime: '11:00',
      cancelledBy: 'requester',
      cancellationReason: 'Test cancellation',
    });

    // Test 3: Query cancelled appointments
    console.log('Test 3: Querying cancelled appointments...');
    const result = await getAppointmentActivities({
      type: 'appointment_cancelled',
      page: 1,
      pageSize: 10,
    });

    console.log(`Found ${result.total} cancelled appointments`);

    console.log('✅ Appointment activities tests completed successfully');
  } catch (error) {
    console.error('❌ Error in appointment activities tests:', (error as Error).message);
    throw error;
  }
}
