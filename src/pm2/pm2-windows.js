const { spawn } = require("node:child_process");
const process = require("node:process");

const windows = process.platform === "win32";
const child = spawn("npm", ["start"], {
    shell: windows,
    windowsHide: true,
    // Give npm and its descendants their own process group on POSIX.
    detached: !windows,
    stdio: ["ignore", "pipe", "pipe"],
});

child.stdout.pipe(process.stdout, { end: false });
child.stderr.pipe(process.stderr, { end: false });

let stopping = false;

function signalGroup(signal) {
    try {
        process.kill(-child.pid, signal);
        return true;
    } catch (error) {
        if (error.code !== "ESRCH") throw error;
        return false;
    }
}

function stop() {
    if (stopping || !child.pid) return;
    stopping = true;
    if (windows) {
        spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
    } else if (signalGroup("SIGTERM")) {
        // npm can exit before the bot. Finish cleanup before PM2's default kill timeout.
        setTimeout(() => signalGroup("SIGKILL"), 1000);
    }
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("message", (message) => {
    if (message === "shutdown") stop();
});

child.on("exit", (code) => {
    process.exitCode = stopping ? 0 : (code ?? 1);
    if (!windows) stop();
    process.channel?.unref();
});
