#!/usr/bin/env node
import process from 'node:process';

import { watchUncaught } from './failure.ts';
import { processIo } from './io.ts';
import { run } from './run.ts';

const argv = process.argv.slice(2);
const io = watchUncaught(argv, processIo());
process.exitCode = await run(argv, io);
