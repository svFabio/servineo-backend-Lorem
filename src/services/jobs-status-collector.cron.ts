import cron from 'node-cron';
import { collectJobsStatus, collectAppointmentStatus } from './jobs-status-collector.service';

export function startJobsStatusCollectorCron(): void {
  cron.schedule('*/5 * * * *', async () => {
    try {
      console.log('Ejecutando recolección de estado de jobs...');
      await collectJobsStatus();
      console.log('Recolección de estado de jobs completada');

      // TELEMETRIA CITAS 
      console.log('Ejecutando recolección de actividades de citas...');
      await collectAppointmentStatus();
      console.log('Recolección de actividades de citas completada');
    } catch (error) {
      console.error('Error en recolección de jobs/citas:', error);
    }
  });

  console.log('✅ Cron job de recolección de estado de jobs y citas iniciado (cada 5 minutos)');
}
