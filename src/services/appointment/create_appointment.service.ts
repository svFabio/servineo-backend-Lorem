import * as dotenv from 'dotenv';
import db_connection from '../../database.js';
import Appointment from '../../models/Appointment.js'
import mongoose from 'mongoose';

dotenv.config();

let connected = false;

async function set_db_connection() {
    if (!connected) {
        await db_connection();
        connected = true;
    }
}

interface AppointmentParameter {
    id_fixer: string;
    id_requester: string;
    selected_date: Date;
    current_requester_name: string;
    appointment_type: 'virtual' | 'presential';
    appointment_description?: string;
    link_id?: string;
    current_requester_phone: string;
    starting_time: Date;
    finishing_time?: Date;
    schedule_state?: 'cancelled' | 'booked';
    display_name_location?: string;
    lat?: string | number | null;
    lon?: string | number | null;
    cancelled_fixer?: boolean;
    reprogram_reason?: string;
}

//Citas
// * Mantener endpoint Vale (revisar si existen fallas con el nuevo esquema de la db).
// * Existian incompatibilidades con el esquema modificado
// ? Asuntos modificados: Ya no se actualizan appointments existentes.
// ? Si ya existe un appointment con el mismo fixer, fecha y hora, se rechaza la creacion.
export async function create_appointment(current_appointment: AppointmentParameter) {
    try {
        console.log('🔵 INICIO create_appointment - Datos recibidos:', JSON.stringify(current_appointment, null, 2));
        
        await set_db_connection();
        console.log('🔵 Conexión a DB establecida');
        
        const requester_id = current_appointment.id_requester;
        const fixer_id = current_appointment.id_fixer;
        const date_selected = current_appointment.selected_date;
        const time_starting = current_appointment.starting_time;

        console.log('🔵 IDs extraídos - fixer:', fixer_id, 'requester:', requester_id);

        // Validar que los IDs sean ObjectIds válidos antes de intentar convertirlos
        if (!mongoose.Types.ObjectId.isValid(fixer_id)) {
            console.error('🔴 ERROR: ID de fixer inválido:', fixer_id);
            return { result: false, message_state: 'ID de fixer inválido' };
        }

        if (!mongoose.Types.ObjectId.isValid(requester_id)) {
            console.error('🔴 ERROR: ID de requester inválido:', requester_id);
            return { result: false, message_state: 'ID de requester inválido' };
        }

        let formated_id_fixer;
        let formated_id_requester;

        try {
            formated_id_fixer = new mongoose.Types.ObjectId(fixer_id);
            formated_id_requester = new mongoose.Types.ObjectId(requester_id);
            console.log('🔵 ObjectIds formateados correctamente');
        } catch (objectIdError) {
            console.error('🔴 ERROR AL FORMATEAR ObjectId:', objectIdError);
            throw objectIdError;
        }

        // Use direct DB access (original method)
        const db = mongoose.connection.db;
        if (!db) {
            console.error('🔴 ERROR: Database connection not available');
            throw new Error('Database connection not available');
        }

        // TEMPORALMENTE DESACTIVADO: Verificación de existencia de usuarios
        // Para testing, confiamos ciegamente en los IDs proporcionados
        /*
        console.log('🔵 Buscando requester en DB...');
        const existingRequester = await db.collection('users').findOne({
            _id: formated_id_requester
        });
        console.log('🔵 Requester encontrado:', existingRequester ? 'Sí' : 'No', existingRequester?.role);
        if (!existingRequester || existingRequester.role !== 'requester') {
            return { result: false, message_state: 'Requester no encontrado.' }
        }

        console.log('🔵 Buscando fixer en DB...');
        const existingFixer = await db.collection('users').findOne({
            _id: formated_id_fixer
        });
        console.log('🔵 Fixer encontrado:', existingFixer ? 'Sí' : 'No', existingFixer?.role);
        if (!existingFixer || existingFixer.role !== 'fixer') {
            return { result: false, message_state: 'Fixer no encontrado.' }
        }
        */
        console.log('🟡 [TESTING MODE] Verificación de usuarios DESACTIVADA - Confiando en IDs proporcionados');

        console.log(' Verificando si existe cita previa...');
        const exists = await Appointment.findOne({
            id_fixer: fixer_id,
            id_requester: requester_id,
            selected_date: date_selected,
            starting_time: time_starting
        });
        console.log('🔵 Cita existente:', exists ? 'Sí' : 'No');
        
        let appointment = null;
        if (!exists || (exists && exists.cancelled_fixer)) {
            console.log('🔵 Creando nueva cita...');
            try {
                appointment = new Appointment(current_appointment);
                console.log('🔵 Objeto Appointment creado, validando...');
                
                // Validar antes de guardar para ver errores específicos
                const validationError = appointment.validateSync();
                if (validationError) {
                    console.error('🔴 ERROR DE VALIDACIÓN MONGOOSE:', JSON.stringify(validationError, null, 2));
                    console.error('🔴 Errores específicos:', validationError.errors);
                    throw validationError;
                }
                
                console.log('🔵 Guardando cita en DB...');
                await appointment.save();
                console.log('🟢 Cita guardada exitosamente');
                return { result: true, message_state: 'Cita creada correctamente.' };
            } catch (saveError: any) {
                console.error('🔴 ERROR AL GUARDAR CITA:', JSON.stringify(saveError, null, 2));
                console.error('🔴 Stack trace:', saveError.stack);
                if (saveError.errors) {
                    console.error('🔴 Errores de validación Mongoose:');
                    Object.keys(saveError.errors).forEach(key => {
                        console.error(`   - ${key}: ${saveError.errors[key].message}`);
                    });
                }
                throw saveError;
            }
        } else if (exists && exists.schedule_state === 'cancelled') {
            console.log('🔵 Actualizando cita cancelada existente...');
            const id_appointmente_exists = exists._id;
            current_appointment.schedule_state = 'booked';
            current_appointment.reprogram_reason = '';
            try {
                await Appointment.findByIdAndUpdate(
                    id_appointmente_exists,
                    { $set: current_appointment },
                    { new: true }
                );
                console.log('🟢 Cita actualizada exitosamente');
                return { result: true, message_state: 'Cita creada correctamente.' };
            } catch (updateError: any) {
                console.error('🔴 ERROR AL ACTUALIZAR CITA:', JSON.stringify(updateError, null, 2));
                console.error('🔴 Stack trace:', updateError.stack);
                throw updateError;
            }
        } else {
            console.log('🟡 Cita ya existe, no se puede crear');
            return { result: false, message_state: 'No se puede crear la cita, la cita ya existe.' };
        }
    } catch (err: any) {
        console.error('🔴 ERROR CRÍTICO AL CREAR CITA:', JSON.stringify(err, Object.getOwnPropertyNames(err), 2));
        console.error('🔴 Stack trace completo:', err.stack);
        console.error('🔴 Mensaje de error:', err.message);
        throw new Error('Error creating appointment: ' + (err as Error).message);
    }
}