'use strict';

function createClothWorker(script, initializers) {
  if (location.protocol !== 'file:') return new Worker(script);

  // File pages can load scripts, but browsers block workers that fetch file URLs.
  const source = initializers.map(initialize => `(${initialize})(self);`).join('\n');
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  try {
    return new Worker(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}
