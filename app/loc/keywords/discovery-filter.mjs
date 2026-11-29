import {keywordScanText} from './content-filter.mjs';

// Suggestion-only projection. Keep the shared content-filter contract intact
// for Item matching and NOR / AND / TO / NAME rule parsing.
const PUNCTUATION_AND_SYMBOLS=/[\p{P}\p{S}]+/gu;
const HAN=/^\p{Script=Han}+$/u;
const LATIN=/^\p{Script=Latin}+$/u;
const HTML_TAG=/<\/?[a-z][a-z0-9:-]*\b(?:[^"'<>]|"[^"]*"|'[^']*')*\/?>/giu;
const RAW_HTML_BLOCK=/<(script|style)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/giu;
const HTML_COMMENT=/<!--[\s\S]*?(?:-->|$)/gu;
const BROKEN_TAG=/<\/?\s*(?:div|span|script|style|section|article|header|footer|main|nav|aside|p|br|hr|a|img|ul|ol|li|table|thead|tbody|tr|td|th|h[1-6]|button|input|textarea|form|label|select|svg|path|iframe|link|meta)\b[^>\r\n]*(?:>|$)/gimu;
const DOUBLE_ENCODED_ENTITY=/&(?:amp;)?(?:lt|gt|quot|apos|nbsp);|&(?:amp;)?#(?:x[0-9a-f]{1,7}|[0-9]{1,8});/giu;
const ENTITY_VALUE=Object.freeze({
  '&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&nbsp;':' ',
  '&amp;':'&','&amp;lt;':'<','&amp;gt;':'>','&amp;quot;':'"','&amp;apos;':"'"
});
const LATIN_HYPHEN_COMPOUND=/\b([a-z]{1,2})[-‐‑‒–—]([a-z]{3,})\b/giu;
const META_TAG_LINE=/^\s*(?:meta[\s_-]*tags?|tags?|媒體標籤|標籤)\s*[:：]\s*(.+?)\s*$/gimu;
const META_TAG_SEPARATOR=/[,，;；|/／、]+/u;

const HAN_STOP_WORDS=new Set([
  // Pronouns and generic references
  '我','你','妳','您','他','她','它','牠','祂','咱',
  '我們','你們','妳們','您們','他們','她們','它們','牠們','祂們',
  '你我','你我他','我你','我他','他我','自己','大家','各位','本人','對方','別人','有人','人們',
  '我的','你的','妳的','您的','他的','她的','它的','我們的','你們的','他們的',
  '這','那','這個','那個','這些','那些','其','其中','此','彼','某','各','每',
  // Function words and discourse connectors
  '的','了','著','過','是','有','無','在','和','與','或','及','而','但','並','也','都',
  '很','更','最','太','才','就','又','還','已','已經','仍','仍然','曾','將','把','被',
  '讓','給','對','於','從','到','向','往','為','為了','以','之','所','則','跟','由','比',
  '不','沒','沒有','不是','不要','不用','無法','如','若','當','如果','因為','所以','因此',
  '但是','不過','然而','並且','而且','以及','或者','同時','另外','就是','只是',
  // Article attribution, credits and source boilerplate
  '作者','原作者','本文作者','作者簡介','編者','編輯','譯者','翻譯','撰文',
  '本文','原文','文章','內容','標題','本篇','這篇','該篇','來源','出處','出自','來自','來自於',
  '轉載','轉載自','轉貼','摘自','轉自','發布','發佈','發表','發文','提供','分享',
  '資料來源','文章來源','圖片來源','影片來源','出版社','版權','例如','等等','如下','上述',
  // Common generic filler
  '其他','目前','現在','之前','之後','相關','進行','使用','可以','可能','應該','需要',
  '必須','透過','如何','什麼','怎麼','為什麼','一個','一些','一種','很多','非常','比較'
]);

const LATIN_STOP_WORDS=new Set([
  // English function words, pronouns and generic filler
  'the','and','for','with','from','nor','name','this','that','these','those','you','your','yours',
  'they','them','their','there','then','than','when','where','what','which','while',
  'who','whom','whose','why','how','not','but','are','was','were','will','would',
  'could','should','have','has','had','been','being','about','into','onto','over',
  'under','also','just','very','more','most','some','many','much','such','only',
  'each','all','any','one','two','three','four','five','etc','via','per',
  'author','source','posted','published','written','translator','editor',
  'meta','metas','tag','tags','content','title','description','example','other',
  // HTML / DOM / CSS residue: these are not removed from source text,
  // only prevented from becoming suggested vocabulary.
  'html','htm','doctype','head','body','div','span','script','style','section',
  'article','header','footer','main','nav','aside','iframe','canvas','svg','path',
  'class','classname','classlist','id','href','src','alt','role','aria','label',
  'data','testid','tabindex','onclick','onload','width','height','margin',
  'padding','display','flex','grid','block','inline','none','true','false',
  'null','undefined','javascript','function','const','return','import','export',
  'default','async','await','props','value','type','name','charset','viewport',
  'stylesheet','rel','target','noopener','noreferrer','px','rem','em'
]);

export function normalizeKeywordDiscoveryToken(value){
  return String(value??'').normalize('NFKC').trim().toLocaleLowerCase('zh-Hant');
}

export function classifyKeywordDiscoveryWord(value){
  const token=normalizeKeywordDiscoveryToken(value);
  const length=Array.from(token).length;
  if(HAN.test(token)&&length>=2&&length<=4&&!HAN_STOP_WORDS.has(token))
    return 'zh';
  const latinParts=token.split(/\s+/u);
  if(latinParts.length&&latinParts.every(part=>{
    const partLength=Array.from(part).length;
    return LATIN.test(part)&&partLength>=3&&!LATIN_STOP_WORDS.has(part);
  }))
    return 'latin';
  return null;
}

export function isKeywordDiscoveryStopWord(value){
  const token=normalizeKeywordDiscoveryToken(value);
  return HAN_STOP_WORDS.has(token)||LATIN_STOP_WORDS.has(token);
}

export function isKeywordDiscoveryWord(value){
  return classifyKeywordDiscoveryWord(value)!==null;
}

function decodeResidualEntities(value){
  let text=value;
  for(let pass=0;pass<2;pass++){
    text=text.replace(DOUBLE_ENCODED_ENTITY,entity=>{
      const named=ENTITY_VALUE[entity.toLowerCase()];
      if(named!==undefined)return named;
      const match=entity.toLowerCase().match(/^&(?:amp;)?#(x[0-9a-f]{1,7}|[0-9]{1,8});$/u);
      if(!match)return entity;
      const hex=match[1][0]==='x';
      const code=Number.parseInt(match[1].slice(hex?1:0),hex?16:10);
      return Number.isInteger(code)&&code>31&&code<=0x10ffff&&
        !(code>=0xd800&&code<=0xdfff)?String.fromCodePoint(code):' ';
    });
  }
  return text;
}

function extractMetaPhrasesFromSource(source){
  const phrases=new Set();
  if(!/(?:meta[\s_-]*tags?|tags?|媒體標籤|標籤)\s*[:：]/iu.test(source))return [];
  for(const match of source.matchAll(META_TAG_LINE)){
    for(const raw of String(match[1]||'').split(META_TAG_SEPARATOR)){
      const phrase=raw.trim()
        .replace(LATIN_HYPHEN_COMPOUND,'$1$2')
        .replace(PUNCTUATION_AND_SYMBOLS,' ')
        .replace(/\s+/gu,' ')
        .trim()
        .toLocaleLowerCase('zh-Hant');
      if(phrase.includes(' ')&&classifyKeywordDiscoveryWord(phrase)==='latin')
        phrases.add(phrase);
    }
  }
  return [...phrases];
}

function projectKeywordDiscoveryText(source){
  let text=source;
  // Some imports contain double-encoded or incomplete markup that has already
  // passed through the shared HTML projection once. Clean it only for discovery.
  text=decodeResidualEntities(text)
    .replace(HTML_COMMENT,' ')
    .replace(RAW_HTML_BLOCK,' ')
    .replace(HTML_TAG,' ')
    .replace(BROKEN_TAG,' ');
  // Preserve conventional short-prefix music labels as one searchable token:
  // J-Pop -> jpop, K-Pop -> kpop. Other punctuation remains a word boundary.
  return text.replace(LATIN_HYPHEN_COMPOUND,'$1$2')
    .replace(PUNCTUATION_AND_SYMBOLS,' ')
    .replace(/\s+/gu,' ')
    .trim();
}

export function keywordDiscoveryProjection(row={}){
  const source=keywordScanText(row);
  return {
    text:projectKeywordDiscoveryText(source),
    metaPhrases:extractMetaPhrasesFromSource(source)
  };
}

export function extractKeywordDiscoveryMetaPhrases(row={}){
  return extractMetaPhrasesFromSource(keywordScanText(row));
}

export function keywordDiscoveryText(row={}){
  return keywordDiscoveryProjection(row).text;
}
