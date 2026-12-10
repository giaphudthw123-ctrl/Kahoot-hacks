import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeHotkey,hotkeyLabel,matchesHotkey} from '../src/app/hotkey.mjs';
test('hotkey: capture supported key and exact modifiers; ignore repeat, composing and meta',()=>{
 const value=normalizeHotkey({key:'K',ctrl:true,alt:false,shift:true});
 assert.equal(hotkeyLabel(value),'Ctrl + Shift + K');
 const event={code:'KeyK',ctrlKey:true,altKey:false,shiftKey:true,metaKey:false,repeat:false,isComposing:false};
 assert.equal(matchesHotkey(value,event),true);
 for(const patch of [{altKey:true},{repeat:true},{metaKey:true},{isComposing:true},{code:'KeyJ'}])assert.equal(matchesHotkey(value,{...event,...patch}),false);
 assert.equal(normalizeHotkey(null),null);assert.equal(matchesHotkey(null,event),false);
 for(const bad of [{...value,key:'Escape'},{...value,key:'Control'},{...value,key:'K',ctrl:false,shift:false},{...value,ctrl:'yes'}])assert.throws(()=>normalizeHotkey(bad));
 assert.equal(normalizeHotkey({key:'F8',ctrl:false,alt:false,shift:false}).key,'F8');
});
