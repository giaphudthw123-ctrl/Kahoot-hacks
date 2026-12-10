import {EventEmitter} from 'node:events';
export class BrowserRouter extends EventEmitter {
  constructor(extension,playwright){
    super();this.extension=extension;this.playwright=playwright;this.mode='extension';
    for(const [mode,peer] of [['extension',extension],['playwright',playwright]])for(const name of ['connected','disconnected','event'])peer.on(name,value=>{if(this.mode===mode)this.emit(name,value);});
  }
  get active(){return this[this.mode];}
  get connected(){return this.active.connected;}
  get code(){return this.extension.code;}
  get port(){return this.extension.port;}
  rotateCode(){return this.extension.rotateCode();}
  request(...args){return this.active.request(...args);}
  select(mode){if(!['extension','playwright'].includes(mode))throw new Error('Chế độ trình duyệt không hợp lệ.');if(mode===this.mode)return;this.emit('disconnected');this.mode=mode;if(this.connected)this.emit('connected');}
  async close(){await Promise.allSettled([this.extension.close(),this.playwright.close()]);}
}
