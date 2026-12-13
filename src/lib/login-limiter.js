'use strict';

const config = require('../config');

const attempts = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;

function getBucket(key, now = Date.now()) {
  const bucket = attempts.get(key);
  if (!bucket || bucket.resetAt <= now) return null;
  return bucket;
}

function isBlocked(key) {
  const bucket = getBucket(key);
  return Boolean(bucket && bucket.count >= MAX_FAILURES);
}

function registerFailure(key) {
  const now = Date.now();
  let bucket = getBucket(key, now);
  if (!bucket) {
    bucket = { count: 0, resetAt: now + WINDOW_MS };
    attempts.set(key, bucket);
  }
  bucket.count += 1;

  if (attempts.size > 5000) {
    for (const [entryKey, entry] of attempts) {
      if (entry.resetAt <= now) attempts.delete(entryKey);
    }
  }

  return MAX_FAILURES - bucket.count;
}

function clearFailures(key) {
  attempts.delete(key);
}

module.exports = { isBlocked, registerFailure, clearFailures, MAX_FAILURES };
