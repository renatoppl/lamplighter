import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const cache = new Map();
const listeners = new Set();

let totalTracked = 0;
let loadedTracked = 0;

function baseUrl() {
  return typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : './';
}

function notify() {
  const ratio = totalTracked > 0 ? Math.min(1, loadedTracked / totalTracked) : 0;
  for (const fn of listeners) fn({ loaded: loadedTracked, total: totalTracked, ratio });
}

export function onAssetProgress(fn) {
  listeners.add(fn);
  notify();
  return () => listeners.delete(fn);
}

/**
 * Deduplicated GLB loader shared across world systems.
 * Concurrent or repeated requests for the same path reuse a single fetch/parse.
 */
export function loadGLB(relativePath, { track = true } = {}) {
  const clean = relativePath.replace(/^\/+/, '');
  if (cache.has(clean)) return cache.get(clean);

  const url = `${baseUrl()}${clean}`;
  if (track) {
    totalTracked++;
    notify();
  }

  const promise = loader
    .loadAsync(url)
    .then(gltf => {
      if (track) {
        loadedTracked++;
        notify();
      }
      return gltf;
    })
    .catch(err => {
      if (track) {
        loadedTracked++;
        notify();
      }
      cache.delete(clean);
      throw err;
    });

  cache.set(clean, promise);
  return promise;
}
