import { parse } from '@azure/core-xml';
import { init } from '@sentry/node';
import database from 'better-sqlite3';
import { schedule } from 'node-cron';
import sqlite from 'sqlite3';

export default {
  async fetch() {
    database();
    sqlite();
    schedule('./task.js');
    parse();
    init('./watch.js');
    return new Response('ok');
  },
};
