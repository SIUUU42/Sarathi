import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { admin } from './routes/admin.js';
import { auth } from './routes/auth.js';
import { courses } from './routes/courses.js';
import { leads } from './routes/leads.js';
import {orders, razorpayWebhook} from './routes/orders.js';
import { media } from './storage.js';


export const app = express();
if(process.env.NODE_ENV === 'production') app.set('trust proxy', 1)

    app.use(helmet({
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, // bank pages open in a popup
      contentSecurityPolicy: { directives: {
        scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
        frameSrc: ['https://*.razorpay.com'],
        connectSrc: ["'self'", 'https:'],
        mediaSrc: ["'self'", 'https:'],
        ...(process.env.NODE_ENV !== 'production' && { upgradeInsecureRequests: null }),
      } },
    }));
    app.use(cors({origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true}));


    app.post('/api/webhooks/razorpay', express.raw({type: 'application/json'}), razorpayWebhook);
    app.use('/api/media', media);
    app.use(express.json({limit: '50kb'}));
    app.use(cookieParser());
    

    const limit= (max) => rateLimit({windowMs: 15 * 60 * 1000, limit : max, message: { error : 'Too many requests, please wait before trying again  (15 minutes)'}});

        app.use(['/api/auth/login', '/api/auth/signup'], limit(20));

app.use(['/api/auth/forgot-password', '/api/auth/reset-password'], limit(10));
app.use(['/api/contact', '/api/bookings'], limit(20));

app.use('/api/auth', auth);
app.use('/api/admin', admin);
app.use('/api', courses, orders, leads);

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
// Serves the built React site, if there is one
const site = fileURLToPath(new URL('../frontend/dist', import.meta.url));
if (existsSync(site)) {
  app.use(express.static(site));
  app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: site }));
}

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Something went wrong' : err.message });
});

