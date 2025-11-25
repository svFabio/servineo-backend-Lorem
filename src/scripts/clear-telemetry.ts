import * as dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config();

// Database connection
async function connectDB() {
    const URI = `mongodb+srv://${process.env.MONGO_USER}:${process.env.MONGO_PASSWORD}@clusterservineo.yotr2ip.mongodb.net/ServineoBD?retryWrites=true&w=majority&appName=ClusterServineo`;

    try {
        await mongoose.connect(URI);
        console.log('✅ Conectado a MongoDB');
        return mongoose.connection.db;
    } catch (error) {
        console.error('❌ Error conectando a MongoDB:', error);
        process.exit(1);
    }
}

async function clearTelemetry(db: any) {
    try {
        console.log('🗑️  Eliminando registros de telemetría de citas...');

        // Eliminar appointment_booked activities
        const bookedResult = await db.collection('activities').deleteMany({
            type: 'appointment_booked'
        });

        // Eliminar appointment_cancelled activities
        const cancelledResult = await db.collection('activities').deleteMany({
            type: 'appointment_cancelled'
        });

        const totalDeleted = bookedResult.deletedCount + cancelledResult.deletedCount;

        console.log(`🗑️  Telemetría eliminada:`);
        console.log(`   - Citas agendadas: ${bookedResult.deletedCount} registros`);
        console.log(`   - Citas canceladas: ${cancelledResult.deletedCount} registros`);
        console.log(`   - Total: ${totalDeleted} registros borrados`);

        return totalDeleted;
    } catch (error) {
        console.error('❌ Error eliminando telemetría:', error);
        throw error;
    }
}

async function main() {
    console.log('🧹 Iniciando limpieza de telemetría...\n');

    const db = await connectDB();
    if (!db) {
        console.error('❌ No se pudo conectar a la base de datos');
        return;
    }

    try {
        await clearTelemetry(db);
        console.log('\n✅ Limpieza completada exitosamente');
        console.log('🧹 Base de datos limpia y lista');
    } catch (error) {
        console.error('❌ Error durante la limpieza:', error);
        process.exit(1);
    } finally {
        await mongoose.disconnect();
        console.log('🔌 Desconectado de MongoDB');
    }
}

// Ejecutar el script
main().catch(console.error);