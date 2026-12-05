import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const root=new URL('../',import.meta.url);
const source=async path=>readFile(new URL(path,root),'utf8');

test('Knowledge Globe test is an isolated Settings panel with empty side regions',async()=>{
  const settings=await source('app/loc/preferences/GlobalSettings.jsx');
  assert.match(settings,/option\('knowledge-globe'/);
  assert.match(settings,/activeSection==='knowledge-globe'\?<KnowledgeGlobeTest\/>:null/);
  assert.match(settings,/dynamic\(\(\)=>import\('\.\/KnowledgeGlobeTest'\)/);

  const page=await source('app/loc/preferences/KnowledgeGlobeTest.jsx');
  assert.match(page,/const \[results,setResults\]=useState\(\[\]\)/);
  assert.match(page,/searchGalaxyRows\(scopes,term/);
  assert.match(page,/selectLocSearchScopes\(\)/);
  assert.match(page,/onSubmit=\{runSearch\}/);
  assert.match(page,/aria-label=\{t\('leftTitle'\)\}/);
  assert.match(page,/aria-label=\{t\('rightTitle'\)\}/);
  assert.match(page,/requestRef\.current\?\.abort\(\)/);
  assert.match(page,/results\.map\(\(item,index\)/);
});
