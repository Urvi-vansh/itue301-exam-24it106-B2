const { spawn } = require('child_process');

function startProcess(label, args) {
  const child = spawn('npm', args, {
    stdio: 'inherit',
    shell: true,
  });

  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${label}] exited with code ${code}`);
    }
  });

  return child;
}

const serverProc = startProcess('server', ['--prefix', 'server', 'run', 'dev']);
const clientProc = startProcess('client', ['--prefix', 'client', 'run', 'dev']);

function shutdown() {
  serverProc.kill();
  clientProc.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
