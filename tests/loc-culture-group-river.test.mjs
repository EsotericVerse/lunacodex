import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {
  buildLocEraIndex,buildLocEraRiver,locEraWindows,mergeLocCultureDensityRows
} from '../app/loc/culture/loc-group-river.mjs';

const rows=[
  {scope_id:'alpha',uid:'OLDERA01',type:'era',title:'早期時代',attr:{period:['OLDPER01']}},
  {scope_id:'alpha',uid:'OLDPER01',type:'period',title:'早期期間',attr:{uid:['OLDATE01','OLDATE02']}},
  {scope_id:'alpha',uid:'OLDATE01',type:'date',title:'早期起點',attr:{date:'2001-01-01'}},
  {scope_id:'alpha',uid:'OLDATE02',type:'date',title:'早期終點',attr:{date:'2002-12-31'}},
  {scope_id:'alpha',uid:'NEWERA01',type:'era',title:'近期時代',attr:{period:['NEWPER01']}},
  {scope_id:'alpha',uid:'NEWPER01',type:'period',title:'近期期間',attr:{uid:['NEWATE01','NEWATE02']}},
  {scope_id:'alpha',uid:'NEWATE01',type:'date',title:'近期起點',attr:{date:'2025-01-01'}},
  {scope_id:'alpha',uid:'NEWATE02',type:'date',title:'近期終點',attr:{date:'2026-12-31'}},
  {scope_id:'beta',uid:'BETERA01',type:'era',title:'另一 Scope 時代',attr:{period:['BETPER01']}},
  {scope_id:'beta',uid:'BETPER01',type:'period',title:'另一 Scope 期間',attr:{uid:['BETDAT01','BETDAT02']}},
  {scope_id:'beta',uid:'BETDAT01',type:'date',title:'另一 Scope 起點',attr:{date:'2024-01-01'}},
  {scope_id:'beta',uid:'BETDAT02',type:'date',title:'另一 Scope 終點',attr:{date:'2024-12-31'}},
  {scope_id:'beta',uid:'BETDAT03',type:'date',title:'另一 Scope 同期定錨',attr:{date:'2001-06-01'}}
];

test('LOC Era index keeps historical Eras even when their Date anchors are outside the current year',()=>{
  const eras=buildLocEraIndex(rows);
  assert.deepEqual(eras.map(row=>row.title),['近期時代','另一 Scope 時代','早期時代']);
  assert.equal(eras.find(row=>row.title==='早期時代').start_date,'2001-01-01');
  assert.equal(eras.find(row=>row.title==='早期時代').end_date,'2002-12-31');
});

test('one selected Era renders its Period and aligns in-window Date anchors from all Scopes',()=>{
  const eras=buildLocEraIndex(rows);
  const selected=eras.find(row=>row.title==='早期時代');
  const windows=locEraWindows(selected);
  const river=buildLocEraRiver(rows,selected.key,windows);
  assert.equal(river.era.title,'早期時代');
  assert.ok(river.groups.some(group=>group.label==='早期期間'));
  assert.deepEqual(river.items.filter(row=>row.entry_type==='lucus')
    .map(row=>row.start_date).sort(),['2001-01-01','2001-06-01','2002-12-31']);
  assert.equal(river.items.some(row=>row.title==='近期時代'),false);
  assert.ok(river.items.some(row=>row.scope_id==='beta'&&row.start_date==='2001-06-01'));
  assert.ok(river.groups.some(group=>group.label==='beta · 時間定錨'));
});

test('initial one-year window filters Date anchors without deleting the historical Era index',()=>{
  const eras=buildLocEraIndex(rows);
  const recent=eras.find(row=>row.title==='近期時代');
  const river=buildLocEraRiver(rows,recent.key,[{startDate:'2026-01-01',endDate:'2026-12-31'}]);
  assert.equal(river.era.title,'近期時代');
  assert.deepEqual(river.items.filter(row=>row.entry_type==='lucus')
    .map(row=>row.start_date),['2026-12-31']);
  assert.equal(eras.length,3);
});

test('LOC density aggregation merges same-day sources across member Scopes',()=>{
  assert.deepEqual(mergeLocCultureDensityRows([
    {scope_id:'alpha',day:new Date('2026-01-01T00:00:00.000Z'),site:'Facebook',item_count:3},
    {scope_id:'beta',day:'2026-01-01',site:'Facebook',item_count:4},
    {scope_id:'alpha',day:'2026-01-02',site:'Threads',item_count:2}
  ]),[
    {day:'2026-01-01',site:'Facebook',item_count:7},
    {day:'2026-01-02',site:'Threads',item_count:2}
  ]);
});

test('LOC Group Culture membership excludes the independent LRS framework',async()=>{
  const action=await readFile(new URL('../app/loc/actions/culture/queries.mjs',import.meta.url),'utf8');
  assert.match(action,/row\?\.scope_id!=='lrunes'/);
});

test('LOC Group Culture reads use date-window predicates and one SQL source aggregate',async()=>{
  const action=await readFile(new URL('../app/loc/actions/culture/queries.mjs',import.meta.url),'utf8');
  const time=action.slice(action.indexOf('export async function queryLocCultureTimeRiver'),
    action.indexOf('export async function queryLocCultureDensity'));
  const density=action.slice(action.indexOf('export async function queryLocCultureDensity'),
    action.indexOf('export async function queryCulture(args'));
  assert.match(time,/t\.type in \('era','period'\)/);
  assert.match(time,/t\.uid in \(\$\{endpoints\}\)/);
  assert.match(time,/timeDatePredicate\(port\.engine,windows,'t'\)/);
  assert.match(density,/g\.date is not null and g\.site is not null/);
  assert.match(density,/lower\(g\.site\) not in \(\$\{privateSites\}\)/);
  assert.match(density,/group by scope_id,day,site/);
  assert.match(action,/PUBLIC_GALAXY_PRIVATE_SITES/);
  assert.doesNotMatch(density,/mapBounded|selectScopeDailyCounts/);
});

test('LOC public Culture uses the merged double river and era navigation without chart remount',async()=>{
  const reader=await readFile(new URL('../app/loc/views/CulturePublicReader.jsx',import.meta.url),'utf8');
  const locReader=await readFile(new URL('../app/loc/views/LocGroupCultureReader.jsx',import.meta.url),'utf8');
  const timeline=await readFile(new URL('../app/modular/modules/culture-timeline/CultureTimeline.jsx',import.meta.url),'utf8');
  assert.match(reader,/scopeId==='loc'\?\<LocGroupCultureReader\/>/);
  assert.match(locReader,/heightVariant='double'/);
  assert.match(locReader,/onEraNavigate=/);
  assert.match(locReader,/Promise\.all\(\[\s*queryLocCultureTimeRiver/);
  assert.match(timeline,/heightVariant==='double'\?null:windowStart/);
  assert.match(timeline,/Culture Era viewport update failed/);
});


test('LOC Culture category label expands Source children while the right icon opens articles',async()=>{
  const reader=await readFile(new URL('../app/loc/views/LocGroupCultureReader.jsx',import.meta.url),'utf8');
  const timeline=await readFile(new URL('../app/modular/modules/culture-timeline/CultureTimeline.jsx',import.meta.url),'utf8');
  const action=await readFile(new URL('../app/loc/actions/culture/queries.mjs',import.meta.url),'utf8');
  assert.match(reader,/onGroupToggle=\{toggleSource\}/);
  assert.match(reader,/onGroupSelect=\{selectSource\}/);
  assert.match(reader,/queryLocCultureArticleList/);
  assert.match(reader,/文章列表/);
  assert.doesNotMatch(reader,/selectedSourceScopes/);
  assert.match(timeline,/button\.dataset\.cultureAction='expand-source'/);
  assert.match(timeline,/open\.dataset\.cultureAction='open-articles'/);
  assert.match(timeline,/event\.stopPropagation\(\);\s*onGroupToggleRef\.current\?\.\(id\)/);
  assert.match(timeline,/event\.stopPropagation\(\);onGroupSelectRef\.current\?\.\(id\)/);
  const articleQuery=action.slice(action.indexOf('export async function queryLocCultureArticleList'),
    action.indexOf('export async function queryCulture(args'));
  assert.match(articleQuery,/locCultureMemberScopes\(\)/);
  assert.match(articleQuery,/union all/);
  assert.match(articleQuery,/g\.culture/);
  assert.match(articleQuery,/g\.site in/);
  assert.match(articleQuery,/list_enabled,\$\{extractColumn\} as extract_enabled/);
  assert.match(articleQuery,/nextOffset/);
});


test('shared article cards put relationships after the body and render URL and MediaLink separately',async()=>{
  const ui=await readFile(new URL('../app/modular/ui.jsx',import.meta.url),'utf8');
  const start=ui.indexOf('export function WorkSummaryCard');
  const end=ui.indexOf('function IncrementalLoad',start);
  const card=ui.slice(start,end);
  assert.ok(start>=0&&end>start,'WorkSummaryCard source was found');
  assert.ok(card.indexOf('{children}')<card.indexOf('ArticleRelationNavigation'),
    'full article body children must precede relation navigation');
  assert.ok(ui.includes("const mediaLinks=externalLinks.filter(link=>String(link.id||'').startsWith('media:'))"));
  assert.ok(ui.includes("row('文章原始網址'"));
  assert.ok(ui.includes("row('媒體連結（MediaLink）'"));
});


test('all shared article readers show Galaxy site source, including ordinary Search and Trace results',async()=>{
  const [ui,search,trace,culture,reader,scopeReader]=await Promise.all([
    readFile(new URL('../app/modular/ui.jsx',import.meta.url),'utf8'),
    readFile(new URL('../app/modular/features/Search.jsx',import.meta.url),'utf8'),
    readFile(new URL('../app/modular/features/trace/TracePlaceResults.jsx',import.meta.url),'utf8'),
    readFile(new URL('../app/modular/features/Culture.jsx',import.meta.url),'utf8'),
    readFile(new URL('../app/loc/views/LocGroupCultureReader.jsx',import.meta.url),'utf8'),
    readFile(new URL('../app/loc/views/CulturePublicReader.jsx',import.meta.url),'utf8')
  ]);
  assert.ok(ui.includes("const sourceLabel=String(source||'').trim()||'來源資料缺失'"));
  assert.ok(ui.includes('<p className="loc-eyebrow">{[scopeId,sourceLabel].filter(Boolean).join(\' · \')}</p>'));
  assert.ok(search.includes("source={readerRow?.site||row.source||row.site||''}"));
  assert.doesNotMatch(search,/source=\{searchParams\?\.get\('identity'\)/);
  assert.ok(trace.includes("source={article?.site||row.site||sourceName||''}"));
  assert.ok(culture.includes("source={detail?.site||work.site||''}"));
  assert.ok(reader.includes("source={detail?.site||row.site||''}"));
  assert.ok(scopeReader.includes("source={fullDetail.site||''}"));
});
