import express from 'express';
import cors from 'cors';
import AppRoutes from './server.routes.js';

const app = express();

// 📡 MIDDLEWARE DE LOGGING GLOBAL - Debe estar ANTES de todo
app.use((req, res, next) => {
    console.log(`📡 [TRAFFIC] Recibida petición: ${req.method} ${req.url}`);
    console.log(`📡 [TRAFFIC] Headers:`, JSON.stringify(req.headers, null, 2));
    next();
});

app.use(cors());
app.use(express.json());

// Log después de parsear el body
app.use((req, res, next) => {
    if (req.body && Object.keys(req.body).length > 0) {
        console.log(`📡 [TRAFFIC] Body recibido:`, JSON.stringify(req.body, null, 2));
    }
    next();
});

app.use(AppRoutes);

export default app;
