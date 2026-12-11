import {matchEvidence,searchUrl} from './search.mjs';
import {validateAnswer} from './shared/answers.mjs';
export function answerSearchUrl(q) {
 const url=new URL(searchUrl(q));
 if(['single','boolean'].includes(q.kind))return url.href;
 const choices=q.options.map(o=>`${o.id}. ${o.text.replace(/^\s*[A-T][.):：]\s*/u,'')}`).join(' | ');
 const instruction=q.kind==='text'?'Chỉ trả về nội dung đáp án ngắn gọn.':q.kind==='multiple'?'Chọn tất cả đáp án đúng. Chỉ trả về các nhãn cách nhau bằng dấu phẩy.':'Sắp xếp các lựa chọn đúng thứ tự. Chỉ trả về toàn bộ nhãn theo thứ tự, cách nhau bằng dấu phẩy.';
 url.searchParams.set('q',`${q.prompt} ${choices} ${instruction}`.slice(0,6000));return url.href;
}
export function matchGoogleAnswer(q,blocks) {
 if(['single','boolean'].includes(q.kind))return matchEvidence(q,blocks);
 const answers=[];
 for(const block of blocks.filter(b=>b?.kind==='ai-overview'&&typeof b.text==='string'&&b.text.length<=12000)){
  const lines=block.text.split(/\r?\n/u).map(s=>s.trim()).filter(s=>/[\p{L}\p{N}]/u.test(s)&&!/^\[(?:(?:Bắt đầu|Kết thúc) phần được đánh dấu|(?:Start|End) of highlighted text)\]$/iu.test(s)&&!/^(?:AI Overview|Thông tin tổng quan do AI tạo|Tổng quan do AI tạo)$/iu.test(s));
  let line=stripDecoration(lines[0]??'').replace(/^(?:đáp án(?: đúng)?(?: là)?|câu trả lời(?: đúng)?(?: là)?|(?:the )?(?:correct )?answer(?: is)?)\s*(?:[:：–—]|-\s+)?\s*/iu,'');
  line=stripDecoration(line);
  if(!line||/\?|\b(?:maybe|perhaps|possibly)\b|có thể|chưa rõ|^(?:Giải thích|Explanation)/iu.test(line))continue;
  let candidate;
  if(q.kind==='text'){
   if(/(?:chưa|không)\s+(?:cung cấp|đưa|gửi)|(?:missing|provide).*(?:options|choices)/iu.test(line))continue;
   if(line.length>200||/\n|[.!]\s+\S/u.test(line))continue;
   candidate={text:line.replace(/[.]$/u,'')};
  }else {
   line=line.replace(/[.]$/u,'').replace(/\s+(?:and|và)\s+/giu,',');
   if(!/^[A-T](?:\s*(?:,|;|→|->|>)\s*[A-T])*$/u.test(line))continue;
   candidate={ids:line.split(/\s*(?:,|;|→|->|>)\s*/u)};
  }
  const valid=validateAnswer({...q,sessionId:q.sessionId??'google',questionId:q.questionId??'google',detectedAt:q.detectedAt??performance.now()},candidate);
  if(valid)answers.push(valid);
 }
 const unique=new Map(answers.map(a=>[JSON.stringify(a),a]));return unique.size===1?[...unique.values()][0]:null;
}

function stripDecoration(value) {
 let text=value.trim().replace(/^(?:(?:✅|✔️?|☑️?|•)\s*)+/u,'');
 for(const [open,close] of [['**','**'],['__','__'],['`','`'],['“','”'],['"','"']]) {
  if(text.startsWith(open)&&text.endsWith(close)&&text.length>open.length+close.length)text=text.slice(open.length,-close.length).trim();
 }
 return text;
}
