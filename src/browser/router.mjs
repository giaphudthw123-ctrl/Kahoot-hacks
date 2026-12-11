import {EventEmitter} from 'node:events';
export class BrowserRouter extends EventEmitter {
  constructor(extension,playwright){
    super();this.extension=extension;this.playwright=playwright;this.mode='extension';
    for(const [mode,peer] of [['extension',extension],['playwright',playwright]])for(const name of ['connected','disconnected','event'])peer.on(name,value=>{if(this.active===peer)this.emit(name,value);});
  }
  get active(){return this.mode==='mouse'?this.extension:this[this.mode];}
  get connected(){return this.active.connected;}
  get code(){return this.extension.code;}
  get port(){return this.extension.port;}
  rotateCode(){return this.extension.rotateCode();}
  request(method,params={},options){return this.active.request(method,method==='start'?{...params,inputMode:this.mode==='mouse'?'mouse':'debugger'}:params,{...options, allowMouse:this.mode==='mouse' && method==='submit'});}
  select(mode){if(!['extension','mouse','playwright'].includes(mode))throw new Error('Chế độ trình duyệt không hợp lệ.');if(mode===this.mode)return;this.emit('disconnected');this.mode=mode;if(this.connected)this.emit('connected');}
  async switchTo(mode){
    if(!['extension','mouse','playwright'].includes(mode))throw new Error('Chế độ trình duyệt không hợp lệ.');
    if(['playwright','mouse'].includes(mode)&&this.extension.connected){
      const result=await this.extension.request('stop',{}, {timeoutMs:4000});
      if(result?.stopped!==true)throw new Error('Chưa xác nhận dừng Extension. Bấm Dừng chơi trong popup rồi thử lại.');
    }
    this.select(mode);
  }
  async close(){await Promise.allSettled([this.extension.close(),this.playwright.close()]);}
}
