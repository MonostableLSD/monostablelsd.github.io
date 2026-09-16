'use strict';
const path = require('node:path');
const { publishPlan } = require('../lib/publish-plan');
try {
  if (process.argv[2] !== 'prepare' || !process.argv[3]) throw new Error('用法：node tools/writer-cli.js prepare <draft.md>');
  console.log(JSON.stringify(publishPlan(path.resolve(__dirname, '..'), path.resolve(process.argv[3]))));
} catch (error) { console.error(error.message); process.exitCode = 1; }
