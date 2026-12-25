import bcrypt from 'bcrypt';
import { JSDOM } from 'jsdom';
import { launch } from 'puppeteer-core';
import sharp from 'sharp';
import { fetch } from 'undici';

export default {
  async fetch() {
    await launch();
    await sharp();
    await bcrypt.hash();
    JSDOM();
    await fetch();
    return new Response('ok');
  },
};
