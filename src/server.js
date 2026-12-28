import { app } from './Backend.js';

if ((process.env.JWT_SECRET || '').length < 32) {
  console.error('Set JWT_SECRET in .env (see .env.example)');
  process.exit(1);
}
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`API running on http://localhost:${port}`));
