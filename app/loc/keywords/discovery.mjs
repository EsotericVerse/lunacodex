import {content_filter} from './content-filter.mjs';
import {keywordDiscoveryProjection,classifyKeywordDiscoveryWord,
  normalizeKeywordDiscoveryToken} from './discovery-filter.mjs';
import {compileKeywordLiteralMatcher} from './literal-matcher.mjs';

// Discovery uses its own lexical filter. The shared content projection remains
// unchanged for Item literal matching and NOR/AND/TO/NAME rule parsing.
export const readableKeywordContent=content_filter;
const normalize=normalizeKeywordDiscoveryToken;

export function existingKeywordSet(rows=[]){
  const found=new Set();
  for(const row of rows){
    if(!['item','pattern'].includes(row?.type))continue;
    const name=row.type==='pattern'?normalize(row.name):'';
    if(name)found.add(name);
    for(const term of row.type==='item'&&Array.isArray(row.lists)?row.lists:[]){
      const key=normalize(term);
      if(key)found.add(key);
    }
  }
  return found;
}

// Match known literals inside new candidates without discarding longer
// unregistered phrases. Compile once; only the visible suggestion page is annotated.
export function createDiscoveryKnownMatcher(rows=[]){
  const known=existingKeywordSet(rows);
  const matcher=compileKeywordLiteralMatcher([...known]);
  return word=>[...matcher.matched(normalize(word))]
    .filter(term=>term!==normalize(word))
    .sort((a,b)=>b.length-a.length||a.localeCompare(b)).slice(0,5);
}

export function createNewKeywordDiscovery(rows=[]){
  const existing=existingKeywordSet(rows);
  const segmenter=new Intl.Segmenter('zh',{granularity:'word'});
  const totals=new Map();
  const tokenCache=new Map();
  const TOKEN_CACHE_LIMIT=16384;
  let read=0,withContent=0;
  function normalizedCandidate(term){
    if(tokenCache.has(term))return tokenCache.get(term);
    const normalized=normalize(term);
    const language=classifyKeywordDiscoveryWord(normalized);
    const candidate=language&&!existing.has(normalized)
      ?{word:normalized,language}:null;
    if(tokenCache.size>=TOKEN_CACHE_LIMIT)tokenCache.clear();
    tokenCache.set(term,candidate);
    return candidate;
  }
  function add(term,seen,body,position,length){
    const candidate=normalizedCandidate(term);
    if(!candidate)return;
    const {word:key,language}=candidate;
    let record=totals.get(key);
    if(!record){
      const sample=body.slice(Math.max(0,position-28),
        Math.min(body.length,position+length+32)).replace(/\s+/gu,' ').trim();
      record={word:key,language,documents:0,occurrences:0,sample};
      totals.set(key,record);
    }
    record.occurrences++;
    if(!seen.has(key)){
      seen.add(key);
      record.documents++;
    }
  }
  function consume(batch=[]){
    for(const row of batch){
      read++;
      const {text:body,metaPhrases}=keywordDiscoveryProjection(row);
      if(!body)continue;
      withContent++;
      const seen=new Set();
      for(const piece of segmenter.segment(body)){
        const token=String(piece.segment||'').trim();
        if(!piece.isWordLike||!token)continue;
        if(!classifyKeywordDiscoveryWord(token))continue;
        // Only complete segmented words are considered. No overlapping
        // substrings or artificial concatenation of adjacent words.
        add(token,seen,body,piece.index,token.length);
      }
      // Preserve explicitly labelled multiword Meta Tags (e.g. "city pop")
      // as a single genre label while still counting their individual words.
      for(const phrase of metaPhrases){
        const position=body.toLocaleLowerCase('zh-Hant').indexOf(phrase);
        add(phrase,seen,body,Math.max(0,position),phrase.length);
      }
    }
    return {read,withContent,limited:false,candidateCount:totals.size,existingCount:existing.size};
  }
  function finish(){
    const candidates=[...totals.values()]
      .sort((a,b)=>b.documents-a.documents||
        b.occurrences-a.occurrences||a.word.localeCompare(b.word));
    const languageCounts=candidates.reduce((counts,row)=>{
      counts[row.language]=(counts[row.language]||0)+1;
      return counts;
    },{zh:0,latin:0});
    return {read,withContent,limited:false,existingCount:existing.size,
      languageCounts,candidates};
  }
  return {consume,finish};
}
