import mongoose from "mongoose";

/**
 * Cached Mongoose connection for Next.js / Vercel serverless functions.
 * Returns true if connected to MongoDB, false if MONGODB_URI is not configured or unreachable.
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

  try {
    if (!globalWithMongoose.mongooseConn) {
      globalWithMongoose.mongooseConn = mongoose.connect(uri, {
        bufferCommands: false,
        serverSelectionTimeoutMS: 5000,
      });
    }
    await globalWithMongoose.mongooseConn;
    return true;
  } catch (err) {
    console.error("MongoDB connection error:", err);
    globalWithMongoose.mongooseConn = null;
    return false;
  }
}
