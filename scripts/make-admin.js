import { run } from '../src/db.js';
const { changes } = run(`UPDATE users SET role = 'admin' WHERE email = ?`, (process.argv[2] || '').toLowerCase());
console.log(changes ? 'Done' : 'No user with that email. Sign up first.');
