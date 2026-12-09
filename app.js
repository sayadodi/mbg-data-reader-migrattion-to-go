'use strict';

/**
 * Zero-dependency Phusion Passenger (CloudLinux Node.js Selector) bridge for MBG DataReader.
 *
 * How it works:
 * 1. Picks an ephemeral localhost port and spawns the static Linux Go binary (`./mbg-server`).
 * 2. Waits for `GET /up` health check so the first cold-start request never returns 502.
 * 3. Streams all HTTP traffic (including multipart Excel uploads and XLSX/PDF downloads)
 *    between Passenger's HTTP listener and the local Go server while forwarding proxy headers.
 * 4. Auto-restarts the Go process on unexpected exit (rate-limited) and shuts down cleanly on SIGTERM.
 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

const APP_DIR = __dirname;
const BIN_PATH = path.join(APP_DIR, 'mbg-server');
const LISTEN_PORT = process.env.PORT || 3000;
const HEALTH_PATH = '/up';
const STARTUP_TIMEOUT_MS = 15000;
const MAX_RESTARTS_PER_MIN = 5;

let goChild = null;
let goPort = null;
let readyPromise = null;
let shuttingDown = false;
const restartTimestamps = [];

function log(level, msg) {
    const line = `[mbg-bridge ${new Date().toISOString()}] [${level}] ${msg}`;
    if (level === 'ERROR') {
        console.error(line);
    } else {
        console.log(line);
    }
}

function findFreePort() {
    return new Promise((resolve, reject) => {
        const probe = net.createServer();
        probe.unref();
        probe.on('error', reject);
        probe.listen(0, '127.0.0.1', () => {
            const addr = probe.address();
            const port = typeof addr === 'object' && addr ? addr.port : 0;
            probe.close(() => {
                if (port > 0) {
                    resolve(port);
                } else {
                    reject(new Error('Failed to allocate local port for mbg-server'));
                }
            });
        });
    });
}

function pingHealth(port) {
    return new Promise((resolve) => {
        const req = http.get(
            {
                hostname: '127.0.0.1',
                port,
                path: HEALTH_PATH,
                timeout: 1500,
            },
            (res) => {
                res.resume();
                resolve(res.statusCode >= 200 && res.statusCode < 500);
            },
        );
        req.on('error', () => resolve(false));
        req.on('timeout', () => {
            req.destroy();
            resolve(false);
        });
    });
}

async function waitForReady(port, child) {
    const deadline = Date.now() + STARTUP_TIMEOUT_MS;
    while (Date.now() < deadline) {
        if (child.exitCode !== null) {
            throw new Error(`mbg-server exited early with code ${child.exitCode}`);
        }
        if (await pingHealth(port)) {
            return;
        }
        await new Promise((r) => setTimeout(r, 120));
    }
    throw new Error(`Timed out waiting for mbg-server on 127.0.0.1:${port}${HEALTH_PATH}`);
}

function canRestartNow() {
    const cutoff = Date.now() - 60000;
    while (restartTimestamps.length > 0 && restartTimestamps[0] < cutoff) {
        restartTimestamps.shift();
    }
    return restartTimestamps.length < MAX_RESTARTS_PER_MIN;
}

function ensureGoServer() {
    if (readyPromise) {
        return readyPromise;
    }

    readyPromise = (async () => {
        if (!fs.existsSync(BIN_PATH)) {
            throw new Error(`Binary not found at ${BIN_PATH}`);
        }

        try {
            fs.chmodSync(BIN_PATH, 0o755);
        } catch {
            // Ignore chmod errors if filesystem already grants execute permission
        }

        const port = await findFreePort();
        const childEnv = {
            ...process.env,
            APP_BASE_PATH: APP_DIR,
            SERVER_HOST: '127.0.0.1',
            SERVER_PORT: String(port),
        };

        log('INFO', `Starting mbg-server on 127.0.0.1:${port}`);
        const child = spawn(BIN_PATH, ['serve', '--host', '127.0.0.1', '--port', String(port)], {
            cwd: APP_DIR,
            env: childEnv,
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        goChild = child;
        goPort = port;

        if (child.stdout) {
            child.stdout.on('data', (chunk) => process.stdout.write(chunk));
        }
        if (child.stderr) {
            child.stderr.on('data', (chunk) => process.stderr.write(chunk));
        }

        child.on('exit', (code, signal) => {
            log('WARN', `mbg-server exited (code=${code}, signal=${signal})`);
            if (goChild === child) {
                goChild = null;
                goPort = null;
                readyPromise = null;
            }
            if (!shuttingDown && canRestartNow()) {
                restartTimestamps.push(Date.now());
                setTimeout(() => {
                    if (!shuttingDown && !goChild) {
                        ensureGoServer().catch((err) => {
                            log('ERROR', `Restart failed: ${err.message}`);
                        });
                    }
                }, 1000).unref();
            }
        });

        await waitForReady(port, child);
        log('INFO', `mbg-server is ready on 127.0.0.1:${port}`);
        return port;
    })().catch((err) => {
        readyPromise = null;
        if (goChild && goChild.exitCode === null) {
            try {
                goChild.kill('SIGTERM');
            } catch {
                // ignore
            }
        }
        goChild = null;
        goPort = null;
        log('ERROR', err.message);
        throw err;
    });

    return readyPromise;
}

function sendUnavailable(req, res) {
    if (res.headersSent) {
        res.end();
        return;
    }
    const wantsJson =
        (req.url && req.url.startsWith('/api/')) ||
        (req.headers.accept && req.headers.accept.includes('application/json') && !req.headers['x-inertia']);

    if (wantsJson) {
        const payload = JSON.stringify({
            ok: false,
            message: 'Layanan sedang memulai ulang, silakan coba beberapa detik lagi.',
        });
        res.writeHead(503, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'Retry-After': '5',
        });
        res.end(payload);
        return;
    }

    res.writeHead(503, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Retry-After': '5',
    });
    res.end(
        `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
            `<meta http-equiv="refresh" content="5"><title>Memulai Layanan — Posyandu Desa Alastengah</title>` +
            `<style>body{font-family:system-ui,sans-serif;background:#F2EFE7;color:#1D211F;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px}` +
            `.card{max-width:440px;background:#fff;border:1px solid #DDD7C9;border-radius:16px;padding:28px;text-align:center}` +
            `h1{font-size:18px;margin:0 0 8px;color:#1B4332}p{font-size:14px;color:#5C645F;margin:0;line-height:1.6}</style></head>` +
            `<body><div class="card"><h1>Layanan Sedang Disiapkan</h1>` +
            `<p>Server aplikasi sedang memulai ulang. Halaman ini akan dimuat ulang otomatis dalam 5 detik.</p></div></body></html>`,
    );
}

const server = http.createServer(async (req, res) => {
    let targetPort = goPort;
    if (!targetPort) {
        try {
            targetPort = await ensureGoServer();
        } catch {
            sendUnavailable(req, res);
            return;
        }
    }

    const headers = { ...req.headers };
    const remoteIp = req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : '127.0.0.1';
    headers['x-forwarded-for'] = headers['x-forwarded-for'] ? `${headers['x-forwarded-for']}, ${remoteIp}` : remoteIp;
    if (!headers['x-forwarded-proto']) {
        const isHttpApp = process.env.APP_URL && process.env.APP_URL.startsWith('http://');
        headers['x-forwarded-proto'] = req.socket && req.socket.encrypted ? 'https' : isHttpApp ? 'http' : 'https';
    }
    if (!headers['x-forwarded-host'] && headers.host) {
        headers['x-forwarded-host'] = headers.host;
    }

    const proxyReq = http.request(
        {
            hostname: '127.0.0.1',
            port: targetPort,
            method: req.method,
            path: req.url,
            headers,
        },
        (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
            proxyRes.pipe(res);
        },
    );

    proxyReq.on('error', (err) => {
        log('ERROR', `Proxy error (${req.method} ${req.url}): ${err.message}`);
        sendUnavailable(req, res);
    });

    req.on('aborted', () => {
        proxyReq.destroy();
    });

    req.pipe(proxyReq);
});

function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    log('INFO', `Shutting down bridge (${signal})`);

    server.close(() => {
        if (goChild && goChild.exitCode === null) {
            goChild.kill('SIGTERM');
        }
        process.exit(0);
    });

    if (goChild && goChild.exitCode === null) {
        try {
            goChild.kill('SIGTERM');
        } catch {
            // ignore
        }
    }

    setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('exit', () => {
    if (goChild && goChild.exitCode === null) {
        try {
            goChild.kill('SIGTERM');
        } catch {
            // ignore
        }
    }
});

// Warm up Go server immediately on Passenger boot
ensureGoServer().catch((err) => {
    log('ERROR', `Initial boot error: ${err.message}`);
});

server.listen(LISTEN_PORT, () => {
    log('INFO', `Passenger bridge listening on ${LISTEN_PORT}`);
});
