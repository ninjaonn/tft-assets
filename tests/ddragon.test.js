import test from 'node:test';
import assert from 'node:assert/strict';
import { ddragonSetNumber, setNumberOfId } from '../lib/ddragon.js';

test('set number is read from every Data Dragon id shape', () => {
  assert.equal(setNumberOfId('DA_19_Ahri'), 19);
  assert.equal(setNumberOfId('DA_Ashe19'), 19);
  assert.equal(setNumberOfId('DA_Akali_TrueDamage19_UniqueTrait'), 19);
  assert.equal(setNumberOfId('DA_GlassCannon'), null);
  assert.equal(setNumberOfId('DA_Artifact_Deathblade'), null);
});

test('the set is the number most champion ids carry', () => {
  const champions = { data: { DA_19_Ahri: {}, DA_Ashe19: {}, DA_17_Leftover: {}, DA_TrainingDummy: {} } };
  assert.equal(ddragonSetNumber(champions), 19);
  assert.throws(() => ddragonSetNumber({ data: { DA_TrainingDummy: {} } }), /no set number/);
});
