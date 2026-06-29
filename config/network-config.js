/**
 * Network Configuration
 * Server, port, and network settings
 */

export const networkConfig = {
    // HTTP Server
    http: {
        port: parseInt(process.env.PORT) || 8080,
        host: process.env.HOST || '0.0.0.0',
        cors: {
            origin: process.env.CORS_ORIGIN || '*',
            methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
            allowedHeaders: ['Content-Type', 'Authorization']
        },
        rateLimit: {
            windowMs: 15 * 60 * 1000, // 15 minutes
            max: 100 // limit each IP to 100 requests per windowMs
        },
        bodyLimit: '100mb'
    },

    // WebSocket Server
    websocket: {
        port: parseInt(process.env.WS_PORT) || 8081,
        host: process.env.WS_HOST || '0.0.0.0',
        pingTimeout: 60000,
        pingInterval: 25000,
        maxHttpBufferSize: 100 * 1024 * 1024, // 100MB
        transports: ['websocket', 'polling']
    },

    // File Transfer
    transfer: {
        maxFileSize: 100 * 1024 * 1024, // 100MB
        chunkSize: 64 * 1024, // 64KB
        timeout: 300000, // 5 minutes
        retries: 3
    },

    // Timeouts
    timeouts: {
        connection: 10000,
        request: 30000,
        response: 60000
    }
};

export default networkConfig;
