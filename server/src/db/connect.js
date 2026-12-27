import dns from 'node:dns';
import mongoose from 'mongoose';

let connectionState = {
  configured: false,
  connected: false,
  error: null,
};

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
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    connectionState = {
      configured: false,
      connected: false,
      error: 'MONGODB_URI is not set in server/.env.',
    };
    console.warn(
      'MongoDB Atlas not configured yet: add MONGODB_URI to server/.env and restart the server.'
    );
    return connectionState;
  }

  mongoose.set('strictQuery', true);
  const options = { serverSelectionTimeoutMS: 10000 };

  try {
    await mongoose.connect(uri, options);
    connectionState = {
      configured: true,
      connected: true,
      error: null,
    };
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
        connectionState = {
          configured: true,
          connected: true,
          error: null,
        };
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
  }
}

export function getDbStatus() {
  return {
    configured: connectionState.configured,
    connected: mongoose.connection.readyState === 1,
    error: connectionState.error,
  };
}
