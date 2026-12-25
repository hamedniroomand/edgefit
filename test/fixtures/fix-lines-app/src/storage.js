import { parse } from '@azure/core-xml';
import { connect } from '@elastic/transport';
import database from 'better-sqlite3';
import { schedule } from 'node-cron';
import sqlite from 'sqlite3';

export default {
  async fetch() {
    database();
    sqlite();
    schedule('./task.js');
    parse();
    connect();
    return new Response('ok');
  },
};
