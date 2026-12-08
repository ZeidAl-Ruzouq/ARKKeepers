import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createArkModel } from '../docs/ark/ark-model.js';

test('the Ark mesh is finite and the portable GLB is valid glTF 2.0', () => {
  const model = createArkModel();
  assert.ok(model.meshes.length >= 4);
  for (const mesh of model.meshes) {
    assert.equal(mesh.positions.length % 9, 0);
    assert.equal(mesh.positions.length, mesh.normals.length);
    assert.ok([...mesh.positions, ...mesh.normals].every(Number.isFinite));
  }
  const bytes = fs.readFileSync(new URL('../docs/assets/ark.glb', import.meta.url));
  assert.equal(bytes.readUInt32LE(0), 0x46546c67);
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const jsonLength = bytes.readUInt32LE(12);
  const document = JSON.parse(
    bytes
      .subarray(20, 20 + jsonLength)
      .toString()
      .trim(),
  );
  assert.equal(document.asset.version, '2.0');
  assert.ok(document.meshes.length);
});
