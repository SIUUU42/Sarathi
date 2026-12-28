# Sarathi

The API is in `src`. The website is in `frontend` (React with plain CSS). Needs Node 22.13 or newer.

## Run it

Terminal 1:

    npm install
    cp .env.example .env
    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
    # paste that after JWT_SECRET= in .env
    npm run seed
    npm run dev

Terminal 2:

    cd frontend
    npm install
    npm run dev

Open http://localhost:5173. To add lessons, create an account on the site, run
`npm run make-admin -- you@example.com` in the main folder, and refresh. An Admin link appears.

## Email

With `SMTP_URL` blank, emails (including reset links) are printed in terminal 1.
To send real ones, set `SMTP_URL`, `MAIL_FROM` and `TEAM_EMAIL` in `.env`.

## Videos

With `S3_BUCKET` blank, videos are stored in `media`. To use S3:

1. Create a bucket and leave "Block all public access" on.
2. Create an IAM user allowed only `s3:GetObject` and `s3:PutObject` on `arn:aws:s3:::YOUR-BUCKET/*`. Put its keys in `.env`.
3. Under Permissions, CORS, paste (with your real address):

       [{ "AllowedOrigins": ["http://localhost:5173"], "AllowedMethods": ["PUT"], "AllowedHeaders": ["*"] }]

## Deploy

Run `npm run build` in `frontend`, then `npm start` in the main folder with `NODE_ENV=production` and
`FRONTEND_URL=https://your-domain`. The backend serves the built site too, so it is one server.

## Endpoints (all start with /api)

| Method and path | Who | What |
|---|---|---|
| POST /auth/signup, /auth/login, /auth/logout | Anyone | Accounts |
| GET /auth/me | Logged in | My Profile |
| GET /courses, /courses/:slug | Anyone | Catalogue |
| GET /courses/:slug/lessons | Enrolled | Video links |
| GET /my/purchases | Logged in | My Purchases |
| POST /auth/forgot-password `{email}`, /auth/reset-password `{token, password}` | Anyone | Password reset |
| POST /orders `{courseId}` | Logged in | Start a payment, or enroll if free |
| POST /orders/verify | Logged in | Confirm a payment |
| POST /webhooks/razorpay | Razorpay | Backup confirmation |
| POST /contact `{name, phone, email, message}` | Anyone | Contact form |
| GET /slots, POST /bookings `{slotId, name, phone, email}` | Anyone | Mentorship calls |
| GET /readiness, POST /readiness `{answers}` | Anyone | Quiz, answers rated 1 to 5 |
| GET /admin/contacts, /admin/bookings | Admin | Submissions |
| POST /admin/courses, /admin/slots, /admin/lessons | Admin | Add content |
| POST /admin/uploads | Admin | Get a link to upload one video |

## Payments

Put Razorpay Test Mode keys in `.env` and turn on automatic capture in the Razorpay dashboard.
Add a webhook for `payment.captured` pointing to `https://YOUR-API/api/webhooks/razorpay`, and put its secret in `.env`.

The checkout code is in `frontend/src/pages/Courses.jsx`.

## Before going live

- Set `NODE_ENV=production` and `FRONTEND_URL`, and use HTTPS.
- SQLite is one file. Use a host with a persistent disk, or move to Postgres.
- Replace the sample courses and quiz questions.

Fonts: Anek and Mukta by Ek Type, SIL Open Font License.
