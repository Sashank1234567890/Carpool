import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

let replSet;

export const setupTestDb = async () => {
    replSet = await MongoMemoryReplSet.create({
        replSet: { count: 1 }
    });
    const uri = replSet.getUri();
    await mongoose.connect(uri);
};

export const clearTestDb = async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
        await collections[key].deleteMany({});
    }
};

export const teardownTestDb = async () => {
    await mongoose.disconnect();
    if (replSet) {
        await replSet.stop();
    }
};
