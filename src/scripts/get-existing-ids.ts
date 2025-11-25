import * as dotenv from 'dotenv';
import mongoose from 'mongoose';
import { MongoClient } from 'mongodb';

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

// Create test users if none exist
async function createTestUsers(db: any) {
    console.log('🔄 Creando usuarios de prueba...');

    const testFixer = {
        _id: new mongoose.Types.ObjectId('68e87a9cdae3b73d8040102f'),
        role: 'fixer',
        name: 'Test Fixer',
        email: 'test.fixer@example.com',
        phone: '04141234567',
        createdAt: new Date(),
        updatedAt: new Date()
    };

    const testRequester = {
        _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439011'),
        role: 'requester',
        name: 'Test Requester',
        email: 'test.requester@example.com',
        phone: '04147654321',
        createdAt: new Date(),
        updatedAt: new Date()
    };

    try {
        await db.collection('users').insertOne(testFixer);
        await db.collection('users').insertOne(testRequester);
        console.log('✅ Usuarios de prueba creados');
        return { fixer: testFixer._id.toString(), requester: testRequester._id.toString() };
    } catch (error) {
        console.error('❌ Error creando usuarios de prueba:', error);
        return null;
    }
}

async function main() {
    console.log('🔍 Buscando IDs de usuarios existentes...\n');

    const db = await connectDB();
    if (!db) {
        console.error('❌ No se pudo conectar a la base de datos');
        return;
    }

    try {
        // Buscar fixer existente
        const existingFixer = await db.collection('users').findOne({ role: 'fixer' });
        let fixerId: string;

        if (existingFixer) {
            fixerId = existingFixer._id.toString();
            console.log('✅ Fixer encontrado:', fixerId);
        } else {
            console.log('⚠️  No se encontró fixer existente, creando usuario de prueba...');
            const testUsers = await createTestUsers(db);
            if (testUsers) {
                fixerId = testUsers.fixer;
            } else {
                console.error('❌ Error creando usuario fixer de prueba');
                return;
            }
        }

        // Buscar requester existente
        const existingRequester = await db.collection('users').findOne({ role: 'requester' });
        let requesterId: string;

        if (existingRequester) {
            requesterId = existingRequester._id.toString();
            console.log('✅ Requester encontrado:', requesterId);
        } else {
            console.log('⚠️  No se encontró requester existente, creando usuario de prueba...');
            const testUsers = await createTestUsers(db);
            if (testUsers) {
                requesterId = testUsers.requester;
            } else {
                console.error('❌ Error creando usuario requester de prueba');
                return;
            }
        }

        console.log('\n🎯 IDs para usar en .env:');
        console.log('=====================================');
        console.log(`NEXT_PUBLIC_TEST_FIXER_ID=${fixerId}`);
        console.log(`NEXT_PUBLIC_TEST_REQUESTER_ID=${requesterId}`);
        console.log('=====================================\n');

        console.log('📝 Copia estas líneas a tu archivo servineo-frontend-Lorem/.env');

    } catch (error) {
        console.error('❌ Error en la búsqueda:', error);
    } finally {
        await mongoose.disconnect();
        console.log('🔌 Desconectado de MongoDB');
    }
}

// Ejecutar el script
main().catch(console.error);