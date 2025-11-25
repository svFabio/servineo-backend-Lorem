import mongoose, { Types } from 'mongoose';
import { Job } from '../models/jobs.model';
import { Activity, ActivityDoc } from '../models/activities.model';
import { logAppointmentBooked, logAppointmentCancelled } from './activities.service';

const FIXER_ID = '68e87a9cdae3b73d8040102f';
const ROLE = 'fixer';
const TYPE = 'daily_jobs_status';

function getBoliviaDate(date?: Date): Date {
  const now = date || new Date();
  const offset = -4;
  return new Date(now.getTime() + offset * 60 * 60 * 1000);
}

function formatDateDDMMAAAA(date: Date): string {
  const boliviaDate = getBoliviaDate(date);
  const day = String(boliviaDate.getUTCDate()).padStart(2, '0');
  const month = String(boliviaDate.getUTCMonth() + 1).padStart(2, '0');
  const year = boliviaDate.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

function getStartOfDayBolivia(date: Date): Date {
  const boliviaDate = getBoliviaDate(date);
  const startOfDay = new Date(boliviaDate);
  startOfDay.setUTCHours(0, 0, 0, 0);
  return startOfDay;
}

function getEndOfDayBolivia(date: Date): Date {
  const boliviaDate = getBoliviaDate(date);
  const year = boliviaDate.getUTCFullYear();
  const month = boliviaDate.getUTCMonth();
  const day = boliviaDate.getUTCDate();
  return new Date(Date.UTC(year, month, day, 27, 59, 59, 999));
}

async function countJobsByStatus(
  fixerId: string,
  startOfDay: Date,
  endOfDay: Date,
): Promise<{ completed: number; pending: number; inProgress: number }> {
  const fixerIdObj = new Types.ObjectId(fixerId);

  const jobs = await Job.find({
    fixerId: fixerIdObj,
    rating: { $exists: false },
    $or: [
      {
        updatedAt: {
          $gte: startOfDay,
          $lte: endOfDay,
        },
      },
      {
        $and: [
          { $or: [{ updatedAt: { $exists: false } }, { updatedAt: null }] },
          {
            createdAt: {
              $gte: startOfDay,
              $lte: endOfDay,
            },
          },
        ],
      },
    ],
  }).lean();

  const completed = jobs.filter((job) => job.status === 'completed').length;
  const pending = jobs.filter((job) => job.status === 'pending').length;
  const inProgress = jobs.filter((job) => job.status === 'in_progress').length;

  return { completed, pending, inProgress };
}

async function findExistingDailyStatus(fixerId: string, date: Date): Promise<ActivityDoc | null> {
  const fixerIdObj = new Types.ObjectId(fixerId);
  const startOfDay = getStartOfDayBolivia(date);
  const endOfDay = getEndOfDayBolivia(date);

  const existing = await Activity.findOne({
    userId: fixerIdObj,
    type: TYPE,
    role: ROLE,
    date: {
      $gte: startOfDay,
      $lte: endOfDay,
    },
  })
    .lean()
    .exec();

  return existing ? (existing as unknown as ActivityDoc) : null;
}

export async function collectJobsStatus(): Promise<void> {
  try {
    const now = new Date();
    const boliviaNow = getBoliviaDate(now);
    const startOfDay = getStartOfDayBolivia(now);
    const endOfDay = getEndOfDayBolivia(now);

    const { completed, pending, inProgress } = await countJobsByStatus(
      FIXER_ID,
      startOfDay,
      endOfDay,
    );

    const total = completed + pending + inProgress;
    const collectionDate = formatDateDDMMAAAA(now);
    const timestamp = getBoliviaDate();

    const existingActivity = await findExistingDailyStatus(FIXER_ID, now);

    const metadata = {
      completed,
      pending,
      inProgress,
      total,
      collectionDate,
    };

    if (existingActivity) {
      await Activity.findByIdAndUpdate(
        existingActivity._id,
        {
          $set: {
            timestamp,
            metadata,
          },
        },
        { new: true },
      ).exec();
    } else {
      const fixerIdObj = new Types.ObjectId(FIXER_ID);
      const date = getStartOfDayBolivia(now);

      const newActivity = new Activity({
        userId: fixerIdObj,
        date,
        role: ROLE,
        type: TYPE,
        metadata,
        timestamp,
      });

      await newActivity.save();
    }
  } catch (error) {
    console.error('Error collecting jobs status:', error);
    throw error;
  }
}

// TELEMETRIA CITAS - Migración histórica de appointments existentes
export async function migrateHistoricalAppointments(): Promise<void> {
  try {
    console.log('🚀 Starting historical appointments migration...');

    const db = mongoose.connection.db!;
    const appointments = await db.collection('appointments').find({}).toArray();

    console.log(`Found ${appointments.length} historical appointments to migrate`);

    let processed = 0;
    let migrated = 0;
    let skipped = 0;
    let errors = 0;

    const batchSize = 100;
    for (let i = 0; i < appointments.length; i += batchSize) {
      const batch = appointments.slice(i, i + batchSize);
      console.log(`Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(appointments.length / batchSize)}`);

      for (const appointment of batch) {
        try {
          const app = appointment as any;

          // Skip if missing required fields
          if (!app._id || !app.id_fixer || !app.id_requester || !app.link_id) {
            skipped++;
            continue;
          }

          // Check if already exists
          const existingActivity = await Activity.findOne({
            type: app.schedule_state === 'cancelled' ? 'appointment_cancelled' : 'appointment_booked',
            'metadata.appointmentId': app._id.toString(),
          });

          if (existingActivity) {
            skipped++;
            continue;
          }

          // Create activity based on status
          if (app.schedule_state === 'booked') {
            await logAppointmentBooked({
              appointmentId: app._id,
              fixerId: app.id_fixer,
              requesterId: app.id_requester,
              jobId: app.link_id,
              appointmentDate: app.selected_date,
              startTime: app.starting_time.toISOString().split('T')[1].substring(0, 5),
            });
            migrated++;
          } else if (app.schedule_state === 'cancelled') {
            await logAppointmentCancelled({
              appointmentId: app._id,
              fixerId: app.id_fixer,
              requesterId: app.id_requester,
              jobId: app.link_id,
              appointmentDate: app.selected_date,
              startTime: app.starting_time.toISOString().split('T')[1].substring(0, 5),
              cancelledBy: 'requester',
              cancellationReason: 'Historical cancellation',
            });
            migrated++;
          }

          processed++;
        } catch (error) {
          errors++;
          console.error(`Error migrating appointment ${appointment._id}:`, (error as Error).message);
        }
      }
    }

    console.log(` Historical appointments migration completed: ${processed} processed, ${migrated} migrated, ${skipped} skipped, ${errors} errors`);

  } catch (error) {
    console.error(' Error in historical appointments migration:', (error as Error).message);
    throw error;
  }
}

// TELEMETRIA CITAS Recolección de actividades de citas
export async function collectAppointmentStatus(): Promise<void> {
  try {
    console.log('🔄 Starting appointment status collection...');

    const now = new Date();
    const windowStart = new Date(now.getTime() - 10 * 60 * 1000); // Últ 10 minutos

    // TELEMETRIA CITAS - HU11-CA5: Buscar appointments nuevos, modificados o reprogramados
    // Ampliar ventana a 30 minutos para capturar citas recientes
    const extendedWindowStart = new Date(now.getTime() - 30 * 60 * 1000);
    const db = mongoose.connection.db!;
    const appointments = await db.collection('appointments').find({
      $or: [
        { createdAt: { $gte: extendedWindowStart } },
        { updatedAt: { $gte: windowStart } },
      ],
    }).toArray();

    console.log(`Found ${appointments.length} appointments to process`);

    let processed = 0;
    let bookedLogged = 0;
    let cancelledLogged = 0;
    let errors = 0;

    for (const appointment of appointments) {
      try {
        const app = appointment as any;

        // TELEMETRIA CITAS - Validar que tenga todos los campos necesarios
        if (!app._id || !app.id_fixer || !app.id_requester || !app.link_id) {
          console.warn(`Skipping appointment ${app._id}: missing required fields`);
          continue;
        }

        // TELEMETRIA CITAS - HU11: Registrar citas agendadas
        if (app.schedule_state === 'booked') {
          // TELEMETRIA CITAS - HU11-CA5: Verificar si es una reprogramación (fecha cambió)
          const existingActivity = await Activity.findOne({
            type: 'appointment_booked',
            'metadata.appointmentId': app._id.toString(),
          });

          if (existingActivity) {
            // Verificar si la fecha cambió
            const existingDate = new Date(existingActivity.metadata.appointmentDate).toDateString();
            const currentDate = new Date(app.selected_date).toDateString();

            if (existingDate !== currentDate) {
              // HU11-CA5: Actualizar actividad con nueva fecha
              await Activity.findByIdAndUpdate(
                existingActivity._id,
                {
                  $set: {
                    'metadata.appointmentDate': app.selected_date,
                    'metadata.startTime': app.starting_time.toISOString().split('T')[1].substring(0, 5),
                    timestamp: getBoliviaDate(),
                  },
                },
              );
              console.log(`Appointment ${app._id} reprogrammed - date updated in activity`);
            }
          } else {
            // Nueva cita agendada
            await logAppointmentBooked({
              appointmentId: app._id,
              fixerId: app.id_fixer,
              requesterId: app.id_requester,
              jobId: app.link_id,
              appointmentDate: app.selected_date,
              startTime: app.starting_time.toISOString().split('T')[1].substring(0, 5),
            });
            bookedLogged++;
          }
        }
        // TELEMETRIA CITAS - HU12: Registrar citas canceladas
        else if (app.schedule_state === 'cancelled') {
          await logAppointmentCancelled({
            appointmentId: app._id,
            fixerId: app.id_fixer,
            requesterId: app.id_requester,
            jobId: app.link_id,
            appointmentDate: app.selected_date,
            startTime: app.starting_time.toISOString().split('T')[1].substring(0, 5),
            cancelledBy: 'requester', // Default assumption
            cancellationReason: 'Cancelled via system',
          });
          cancelledLogged++;
        }

        processed++;
      } catch (error) {
        errors++;
        console.error(`Error processing appointment ${appointment._id}:`, (error as Error).message);
      }
    }

    console.log(` Appointment status collection completed: ${processed} processed, ${bookedLogged} booked logged, ${cancelledLogged} cancelled logged, ${errors} errors`);

  } catch (error) {
    console.error(' Error in appointment status collection:', (error as Error).message);
    throw error;
  }
}
