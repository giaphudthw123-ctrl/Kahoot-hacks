import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {findBrave} from '../src/browser/playwright-bridge.mjs';
test('Brave discovery finds an existing standard installation and never falls back to a personal Chrome profile',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'brave-discovery-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const file=path.join(root,'BraveSoftware','Brave-Browser','Application','brave.exe');
 await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,'fixture');
 assert.equal(await findBrave({LOCALAPPDATA:root},'win32'),file);
 await assert.rejects(findBrave({},'win32'),/Chưa tìm thấy Brave/);
});
