import 'express';
import { Request, Response } from 'express';
import * as CreateAppointmentService from '../../services/appointment/create_appointment.service.js';

// * Fixed: fix, controladores deben devolver siempre status codes, dataExists no debe existir
// *Fixed: no esta devolviendo status code con json de respuesta, revisar dataExists
// * preguntar a vale que necesita de devolucion
// * boolean si se pudo o no

// * Mantener endpoint Vale (revisar si existen fallas con el nuevo esquema de la db).
// * Existian incompatibilidades con el esquema modificado
// ? Asuntos modificados: Ya no se actualizan appointments existentes.
// ? Si ya existe un appointment con el mismo fixer, fecha y hora, se rechaza la creacion.
export async function createAppointment(req: Request, res: Response) {
    console.log('🔵 [CONTROLLER] Iniciando createAppointment...');
    try {
        const appointmentData = req.body;
        console.log('🔵 [CONTROLLER] Datos recibidos del body:', JSON.stringify(appointmentData, null, 2));

        if (!appointmentData || Object.keys(appointmentData).length === 0) {
            console.log('🟡 [CONTROLLER] Body vacío o sin datos');
            return res.status(400).json({ success: false, message: 'Parametros insuficientes en el body.' });
        }

        console.log('🔵 [CONTROLLER] Llamando al servicio create_appointment...');
        const { result, message_state } = await CreateAppointmentService.create_appointment(appointmentData);

        console.log('🔵 [CONTROLLER] Respuesta del servicio - result:', result);
        console.log('🔵 [CONTROLLER] Respuesta del servicio - message_state:', message_state);
        
        if (!result) {
            if (message_state === 'ID de fixer inválido') {
                console.log('🟡 [CONTROLLER] ID de fixer inválido');
                return res.status(400).json({
                    success: false,
                    message: 'ID de fixer inválido - debe ser un ObjectId válido de MongoDB'
                });
            }
            if (message_state === 'ID de requester inválido') {
                console.log('🟡 [CONTROLLER] ID de requester inválido');
                return res.status(400).json({
                    success: false,
                    message: 'ID de requester inválido - debe ser un ObjectId válido de MongoDB'
                });
            }
            if (message_state === 'Fixer no encontrado.') {
                console.log('🟡 [CONTROLLER] Fixer no encontrado');
                return res.status(400).json({
                    success: false,
                    message: 'No se pudo crear la cita correctamente, id de fixer no encontrado'
                });
            }
            if (message_state === 'Requester no encontrado.') {
                console.log('🟡 [CONTROLLER] Requester no encontrado');
                return res.status(400).json({
                    success: false,
                    message: 'No se pudo crear la cita correctamente, id de requester no encontrado'
                });
            }
            console.log('🟡 [CONTROLLER] Cita ya existe');
            return res.status(400).json({
                success: false,
                message: 'No se pudo crear la cita, la cita actual ya existe.',
            });
        } else {
            console.log('🟢 [CONTROLLER] Cita creada exitosamente');
            return res.status(200).json({
                success: true,
                message: 'Cita creada satisfactoriamente.',
                created: result,
            });
        }

    } catch (err: any) {
        console.error('🔴 [CONTROLLER] ERROR CRÍTICO:', JSON.stringify(err, Object.getOwnPropertyNames(err), 2));
        console.error('🔴 [CONTROLLER] Stack trace:', err.stack);
        console.error('🔴 [CONTROLLER] Mensaje:', err.message);
        return res
            .status(500)
            .json({ success: false, message: 'Error de servidor.', error: (err as Error).message });
    }
}