import mongoose, { Schema, Types } from 'mongoose';

/**
 * TELEMETRIA CITAS - HU11 y HU12
 * Modelo extendido para incluir actividades de citas
 * - appointment_booked: Registro automático cuando se agenda una cita
 * - appointment_cancelled: Registro cuando una cita es cancelada
 * Campos adicionales en metadata: appointmentId, fixerId, requesterId, jobId, appointmentDate, startTime, cancelledBy, cancellationReason, cancelledAt
 */

const activitySchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    date: {
      type: Date,
      required: true,
    },
    role: {
      type: String,
      enum: ['visitor', 'requester', 'fixer'],
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'login',
        'search',
        'click',
        'review',
        'session_start',
        'session_end',
        'daily_jobs_status',
        // TELEMETRIA CITAS - HU11 y
        'appointment_booked',
        'appointment_cancelled',
      ],
      required: true,
      index: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    strict: false,
  },
);

activitySchema.index({ userId: 1, type: 1 });
activitySchema.index({ type: 1, 'metadata.jobId': 1 });
activitySchema.index({ userId: 1, type: 1, 'metadata.jobId': 1 });

// TELEMETRIA CITAS - Indices para consultas de appointments
activitySchema.index({ type: 1, 'metadata.appointmentId': 1 }, { unique: true, sparse: true });
activitySchema.index({ type: 1, 'metadata.appointmentDate': 1 });
activitySchema.index({ type: 1, 'metadata.cancelledAt': 1 });
activitySchema.index({ 'metadata.fixerId': 1, type: 1 });
activitySchema.index({ 'metadata.requesterId': 1, type: 1 });

const ActivityModel = mongoose.models.Activity || mongoose.model('Activity', activitySchema, 'activities');

export const Activity = ActivityModel;

export interface ActivityDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  date: Date;
  role: 'visitor' | 'requester' | 'fixer';
  type:
    | 'login'
    | 'search'
    | 'click'
    | 'review'
    | 'session_start'
    | 'session_end'
    | 'daily_jobs_status'
    // TELEMETRIA CITAS - HU11 y HU12
    | 'appointment_booked'
    | 'appointment_cancelled';
  metadata: {
    button?: string;
    searchTerm?: string;
    duration?: number;
    clickCount?: number;
    jobTitle?: string;
    jobId?: string | Types.ObjectId;
    // TELEMETRIA CITAS - Campos para appointments
    appointmentId?: string | Types.ObjectId;
    fixerId?: string | Types.ObjectId;
    requesterId?: string | Types.ObjectId;
    appointmentDate?: Date;
    startTime?: string;
    cancelledBy?: 'fixer' | 'requester';
    cancellationReason?: string;
    cancelledAt?: Date;
    [key: string]: any;
  };
  timestamp: Date;
}
