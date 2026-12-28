import app from '../server/src/app.js';
import { connectToDatabase } from '../server/src/db/connect.js';

export default async function handler(req, res) {
  await connectToDatabase();
  return app(req, res);
}
