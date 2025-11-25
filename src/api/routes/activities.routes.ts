import { Router } from 'express';
import * as ActivityController from '../controllers/activities.controller.js';

const router = Router();

router.post('/ActivityReviews', ActivityController.createActivityController);
router.get('/ActivityReviews', ActivityController.getActivities);

// TELEMETRIA CITAS - HU11: Endpoint para consultar citas agendadas
router.get('/appointments/booked', ActivityController.getBookedAppointments);

// TELEMETRIA CITAS - HU12: Endpoint para consultar citas canceladas
router.get('/appointments/cancelled', ActivityController.getCancelledAppointments);

// TELEMETRIA CITAS - ENDPOINTS TEMPORALES PARA TESTING
// TODO: Remover en producción

// POST /api/activities/appointments/migrate - Migración de datos históricos (ejecutar UNA SOLA VEZ)
router.post('/appointments/migrate', ActivityController.migrateAppointments);

// POST /api/activities/appointments/sync - Sincronización manual forzada (para testing)
router.post('/appointments/sync', ActivityController.syncAppointments);

// GET /api/activities/telemetry/cancellation-attribution - Frontend compatibility
router.get('/telemetry/cancellation-attribution', ActivityController.getCancelledAppointments);

// TEMPORAL: Crear usuarios de prueba
// TODO: Remover en producción
router.post('/test/create-users', ActivityController.createTestUsers);

export default router;
