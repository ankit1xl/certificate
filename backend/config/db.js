import mongoose from 'mongoose';
import env from './env.js';

mongoose.set('strictQuery', true);

export async function connectDb(uri = env.MONGODB_URI) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  // Unique indexes carry the duplicate-prevention guarantees, so wait for them before serving.
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}
export const disconnectDb = () => mongoose.disconnect();
