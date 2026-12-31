// Starts one temporary MongoDB and runs every test file in parallel, each in its own database.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { MongoMemoryServer } from 'mongodb-memory-server';

const systemBinary = ['C:/Program Files/MongoDB/Server/7.0/bin/mongod.exe', '/usr/bin/mongod'].find((p) => fs.existsSync(p));
const mongo = await MongoMemoryServer.create({
  instance: { launchTimeout: 60_000 },
  binary: systemBinary ? { systemBinary, checkMD5: false } : undefined,
});
const picked = process.argv.slice(2);
const files = picked.length ? picked : fs.readdirSync('tests').filter((f) => f.endsWith('.test.js')).map((f) => `tests/${f}`);
const child = spawn(process.execPath, ['--test', '--test-concurrency=4', ...files], { stdio: 'inherit', env: { ...process.env, TEST_MONGO_URI: mongo.getUri() } });
child.on('exit', async (code) => { await mongo.stop(); process.exit(code ?? 1); });
