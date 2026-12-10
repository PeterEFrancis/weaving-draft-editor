/* Build yarn meshes away from the UI; buffers are transferred, never copied. */
'use strict';

function startClothRendererWorker(root) {
  const builder = new root.ClothMeshBuilder();
  root.onmessage = ({ data }) => {
    try {
      const mesh = builder.setState(data);
      root.postMessage({ id: data.id, final: data.final, mesh }, [mesh.vertices.buffer, mesh.indices.buffer]);
    } catch (error) {
      root.postMessage({ type: 'error', id: data.id, message: error.message || 'The cloth mesh could not be built.' });
    }
  };
}

if (typeof importScripts === 'function') {
  importScripts('cloth-renderer.js?v=local-workers-1');
  startClothRendererWorker(self);
}
