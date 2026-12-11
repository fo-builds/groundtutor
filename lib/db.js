import { MongoClient } from "mongodb";

let client;

export async function db() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI not set");
  if (!client) {
    client = new MongoClient(process.env.MONGODB_URI);
    await client.connect();
  }
  return client.db(process.env.MONGODB_DB || "groundtutor");
}
