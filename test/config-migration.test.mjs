import test from 'node:test';
import assert from 'node:assert/strict';
import {migrateProviderFields} from '../src/app/config-migration.mjs';
test('0.1.10 provider reset removes legacy endpoint/model once while preserving pairing/key and later explicit saves',()=>{
 const old={endpoint:'https://old.example/v1',model:'old',apiKey:'fixture-secret',pairingCode:'fixed',pairing:{token:'fixture-token'},answerMode:'both'};
 const result=migrateProviderFields(old);
 assert.equal(result.endpoint,undefined);assert.equal(result.model,undefined);assert.equal(result.answerMode,'google');assert.equal(result.apiKey,old.apiKey);assert.deepEqual(result.pairing,old.pairing);assert.equal(result.pairingCode,old.pairingCode);
 const explicitlySaved={...result,endpoint:'https://new.example/v1',model:'new',answerMode:'api'};
 assert.equal(migrateProviderFields(explicitlySaved),explicitlySaved);assert.equal(old.endpoint,'https://old.example/v1');
});
