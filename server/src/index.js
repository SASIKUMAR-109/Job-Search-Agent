import 'dotenv/config';
import app from './app.js';
import { connectToDatabase } from './db/connect.js';

const PORT = Number.parseInt(process.env.PORT || '5000', 10) || 5000;

async function start() {
  await connectToDatabase();
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`Job Search Agent backend running at http://localhost:${PORT}`);
  });
}

start();
