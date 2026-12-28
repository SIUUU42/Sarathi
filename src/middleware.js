import jwt from 'jsonwebtoken';
import { get } from './db.js';


export class HttpError extends Error {
    constructor(status, message) { super(message); this.status = status; }

}

//Denies bad input before it reaches the route and strips unknown fields

export const validate = (schema) => (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
        return res.status(400).json({
      error: 'Invalid input',
      fields: result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
  }
  req.body = result.data;
  next();
};

export function requireAuth(req, res, next) {
  let payload;
  try {
    payload = jwt.verify(req.cookies.token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Please log in');
  }
  req.user = get('SELECT id, name, email, phone, role FROM users WHERE id = ? AND token_version = ?', Number(payload.sub), payload.v ?? -1);
  if (!req.user) throw new HttpError(401, 'Please log in');
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') throw new HttpError(403, 'Admins only');
  next();
}




