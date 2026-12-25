import mongoose from "mongoose";

/**
 * Cached Mongoose connection for Next.js / Vercel serverless functions.
 * Returns true if connected to MongoDB, false if MONGODB_URI is not configured yet.
 */
const globalWithMongoose = globalThis as unknown as {
  mongooseConn?: Promise<typeof mongoose> | null;
};

export async function connectMongoDB(): Promise<boolean> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    return true;
  }

  if (!globalWithMongoose.mongooseConn) {
    globalWithMongoose.mongooseConn = mongoose.connect(uri, {
      bufferCommands: false,
    });
  }

  await globalWithMongoose.mongooseConn;
  return true;
}
