import dns from 'node:dns';
import mongoose from 'mongoose';

let connectionState = {
  configured: false,
  connected: false,
  error: null,
};

let connectPromise = null;

function isSrvDnsError(err) {
  const msg = String(err?.message || '');
  const code = String(err?.code || '');
  return (
    msg.includes('querySrv') &&
    (code === 'ECONNREFUSED' ||
      code === 'EREFUSED' ||
      code === 'ETIMEOUT' ||
      msg.includes('ECONNREFUSED') ||
      msg.includes('EREFUSED') ||
      msg.includes('ETIMEOUT'))
  );
}

export async function connectToDatabase() {
  if (mongoose.connection.readyState === 1) {
    connectionState = { configured: true, connected: true, error: null };
    return connectionState;
  }

  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    connectionState = {
      configured: false,
      connected: false,
      error: 'MONGODB_URI is not set in environment variables.',
    };
    console.warn(
      'MongoDB Atlas not configured yet: add MONGODB_URI to server/.env (or Vercel env vars).'
    );
    return connectionState;
  }

  if (connectPromise) {
    return connectPromise;
  }

  mongoose.set('strictQuery', true);
  const options = { serverSelectionTimeoutMS: 10000 };

  connectPromise = (async () => {
    try {
      await mongoose.connect(uri, options);
      connectionState = { configured: true, connected: true, error: null };
      console.log('Connected to MongoDB Atlas');
      return connectionState;
    } catch (err) {
      if (isSrvDnsError(err) && uri.startsWith('mongodb+srv://')) {
        console.warn(
          'Local DNS refused MongoDB SRV lookup; retrying with 8.8.8.8 / 1.1.1.1...'
        );
        try {
          dns.setServers(['8.8.8.8', '1.1.1.1']);
          await mongoose.connect(uri, options);
          connectionState = { configured: true, connected: true, error: null };
          console.log('Connected to MongoDB Atlas (via fallback DNS)');
          return connectionState;
        } catch (retryErr) {
          connectionState = {
            configured: true,
            connected: false,
            error: retryErr.message || 'Failed to connect to MongoDB Atlas.',
          };
          console.error('MongoDB Atlas connection failed:', connectionState.error);
          return connectionState;
        }
      }

      connectionState = {
        configured: true,
        connected: false,
        error: err.message || 'Failed to connect to MongoDB Atlas.',
      };
      console.error('MongoDB Atlas connection failed:', connectionState.error);
      return connectionState;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export function getDbStatus() {
  return {
    configured: Boolean(process.env.MONGODB_URI?.trim()),
    connected: mongoose.connection.readyState === 1,
    error: mongoose.connection.readyState === 1 ? null : connectionState.error,
  };
}
