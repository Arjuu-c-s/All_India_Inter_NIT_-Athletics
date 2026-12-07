const http = require('http');
const { exec } = require('child_process');
const app = require('./app');
const config = require('./config');
const { initializeDatabase } = require('./db/initDb');

function openBrowser(url) {
  if (process.env.NO_OPEN === 'true') return;
  const startCmd =
    process.platform === 'win32'
      ? `start "" "${url}"`
      : process.platform === 'darwin'
      ? `open "${url}"`
      : `xdg-open "${url}"`;
  exec(startCmd, () => {});
}

async function startServer() {
  try {
    // 1. Ensure database schema and seeds are loaded
    await initializeDatabase();

    // 2. Start HTTP server
    const server = http.createServer(app);

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.log('\n===================================================================');
        console.log(`ℹ️  PORT ${config.port} IS ALREADY ACTIVE`);
        console.log(`The Athletics Meet server is already running in another terminal.`);
        console.log(`→ Opening web app in your browser: http://localhost:${config.port}`);
        console.log('===================================================================\n');
        openBrowser(`http://localhost:${config.port}`);
        process.exit(0);
      } else {
        console.error('Server startup error:', err);
        process.exit(1);
      }
    });

    server.listen(config.port, () => {
      const url = `http://localhost:${config.port}`;
      console.log(`\n===================================================================`);
      console.log(`  ALL INDIA INTER NIT ATHLETICS & YOGA 2026-27 - SERVER IS ACTIVELY RUNNING`);
      console.log(`===================================================================`);
      console.log(`  → Web Application URL : ${url}`);
      console.log(`  → Host Institute      : ${config.defaults.hostInstitute}`);
      console.log(`  → Mode                : ${config.nodeEnv}`);
      console.log(`\n  ℹ️  NOTE: Your command line is NOT frozen or stuck!`);
      console.log(`     A web server stays active in this window to process requests.`);
      console.log(`     • Open ${url} in your browser to use the app.`);
      console.log(`     • To stop the server at any time, press Ctrl + C in this terminal.`);
      console.log(`===================================================================\n`);

      // Automatically launch the default browser
      openBrowser(url);
    });

    const shutdown = () => {
      console.log('\nShutting down server gracefully...');
      server.close(() => {
        console.log('Server stopped.');
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Fatal startup error:', err);
    process.exit(1);
  }
}

startServer();
