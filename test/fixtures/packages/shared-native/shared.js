'use strict';

const fs = require('node:fs');

exports.watch = () => fs.watch('.');
fs.watch('.');
