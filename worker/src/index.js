import builds from './builds.json';
import champions from './champions.json';
import ids from './ids.json';
import { createApp } from './app.js';

export default createApp(ids, champions, builds);
