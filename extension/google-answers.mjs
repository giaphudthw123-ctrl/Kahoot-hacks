import {matchEvidence,searchUrl} from './search.mjs';
import {validateAnswer} from './shared/answers.mjs';
export function answerSearchUrl(q) {
 const url=new URL(searchUrl(q));
 if(q.kind==='single')return url.href;
 const choices=q.options.map(o=>`${o.id}. ${o.text.replace(/^\s*[A-T][.):：]\s*/u,'')}`).join(' | ');
 const instruction=q.kind==='boolean'?'Chỉ trả về Đúng hoặc Sai.':q.kind==='text'?'Chỉ trả về đúng một đáp án trên một dòng. Chỉ ghi nội dung đáp án ngắn gọn. Bỏ tên gọi khác, phương án thay thế và giải thích.':q.kind==='multiple'?'Chọn tất cả đáp án đúng. Chỉ trả về các nhãn cách nhau bằng dấu phẩy.':`Sắp xếp các lựa chọn. Chỉ trả về thứ tự các ký tự ${q.options.map(o=>o.id).join(', ')} trên một dòng, cách nhau bằng dấu phẩy. Dùng mỗi ký tự đúng một lần. Bỏ phần giải thích.`;
 url.searchParams.set('q',`${q.prompt} ${choices} ${instruction}`.slice(0,6000));return url.href;
}
export function matchGoogleAnswer(q,blocks) {
 if(q.kind==='single')return matchEvidence(q,blocks);
 const answers=[];
 for(const block of blocks.filter(b=>b?.kind==='ai-overview'&&typeof b.text==='string'&&b.text.length<=12000)){
  const lines=block.text.split(/\r?\n/u).map(stripDecoration).filter(s=>/[\p{L}\p{N}]/u.test(s)&&!/^\[(?:(?:Bắt đầu|Kết thúc) phần được đánh dấu|(?:Start|End) of highlighted text)\]$/iu.test(s)&&!/^(?:AI Overview|Thông tin tổng quan do AI tạo|Tổng quan do AI tạo)$/iu.test(s));
  const first=lines[0]??'';
  const heading=/^(?:đáp án(?: đúng)?(?: là)?|câu trả lời(?: đúng)?(?: là)?|(?:the )?(?:correct )?answer(?: is)?)(?=\s|[:：–—-]|$)\s*(?:[:：–—]|-\s+)?\s*/iu;
  const orderHeading=/^(?:thứ tự(?: đúng)?(?: là)?|correct order(?: is)?|kết quả)\s*[:：]\s*/iu;
  let line=first.replace(heading,'');
  if(q.kind==='order')line=line.replace(orderHeading,'');
  if(!line&&first)line=lines[1]??'';
  line=stripDecoration(line);
  if(q.kind==='boolean'){
   const verdict=booleanAnswer(q,line)??matchEvidence(q,[block]);
   if(verdict)answers.push(verdict);
   continue;
  }
  if(!line||/\?|\b(?:maybe|perhaps|possibly)\b|có thể|chưa rõ|^(?:Giải thích|Explanation)/iu.test(line))continue;
  let candidate;
  if(q.kind==='text'){
   if(/(?:chưa|không)\s+(?:cung cấp|đưa|gửi)|(?:missing|provide).*(?:options|choices)/iu.test(line))continue;
   if(line.length>200||/\n|[.!]\s+\S/u.test(line))continue;
   const primary = stripDecoration(line.replace(/[.]$/u, '').replace(
    /\s+\((?:hoặc|hay còn gọi là|còn gọi là|or|also known as|aka)\s+[^()]+\)$/iu, ''
   ));
   // Keep meaningful parentheses in titles. Reject competing answers without
   // an explicit parenthetical marking one as an alternate name.
   if (/\s(?:hoặc|or)\s/iu.test(primary)) continue;
   candidate={text:primary};
  }else if(q.kind==='order'){
   const ids = readOrderLabels(line);
   if(!ids)continue;
   candidate={ids};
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
  if(text.startsWith(open)&&text.endsWith(close)){
   const inner=text.slice(open.length,-close.length).trim();
   if(inner&&!inner.includes(close))text=inner;
  }
 }
 return text;
}

function readOrderLabels(line) {
 const sequence = stripDecoration(line.replace(/\.$/u,''));
 if (/^[A-T]{2,20}$/u.test(sequence)) return [...sequence];
 const labels = sequence.split(/(?:\s*(?:,|;|→|->|>|–|—|-)\s*|\s+)/u).map(stripDecoration);
 return labels.every(label => /^[A-T]$/iu.test(label)) ? labels.map(label=>label.toUpperCase()) : null;
}

// Match verdict words to the choices actually displayed. The DOM order can vary.
function booleanAnswer(q, line) {
 const clause = line.replace(/^(?:kết luận\s*[:：]|(?:mệnh đề|nhận định|khẳng định|phát biểu)(?: này| trên)?\s+(?:là\s+)?|(?:this|the) statement is\s+)/iu,'').trim();
 const match = /^(?:(\w)[.):：]\s*)?([\p{L}*_"“”`]+)[.!]?$/u.exec(clause);
 if(!match)return null;
 const kind = verdictWord(match[2]);
 if(kind===null)return null;
 const choices=q.options.filter(option=>verdictWord(option.text.replace(/^\s*[A-T][.):：]\s*/u,''))===kind);
 if(choices.length!==1||(match[1]&&match[1].toUpperCase()!==choices[0].id))return null;
 return {ids:[choices[0].id]};
}

function verdictWord(value) {
 const word=stripDecoration(value).toLocaleLowerCase('vi').trim();
 if(word==='đúng'||word==='true')return true;
 if(word==='sai'||word==='false')return false;
 return null;
}
