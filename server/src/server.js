import dotenv from "dotenv";
dotenv.config();

import http from "http";
import app from "./app.js";
import connectDB from "./config/db.js";
import { attachSockets } from "./sockets/index.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    await connectDB();

    const server = http.createServer(app);
    attachSockets(server);

    server.listen(PORT, () => {
        console.log(`CabPool server running on port ${PORT}`);
    });
};

startServer();
