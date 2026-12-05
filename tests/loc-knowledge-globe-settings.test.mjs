import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {knowledgeGlobePositions} from '../app/loc/preferences/knowledge-globe-graph.mjs';

const root=new URL('../',import.meta.url);
const source=async path=>readFile(new URL(path,root),'utf8');

test('Knowledge Globe test is an isolated Settings panel with empty side regions',async()=>{
  const settings=await source('app/loc/preferences/GlobalSettings.jsx');
  assert.match(settings,/option\('knowledge-globe'/);
  assert.match(settings,/activeSection==='knowledge-globe'\?<KnowledgeGlobeTest\/>:null/);
  assert.match(settings,/dynamic\(\(\)=>import\('\.\/KnowledgeGlobeTest'\)/);

  const page=await source('app/loc/preferences/KnowledgeGlobeTest.jsx');
  assert.match(page,/const \[results,setResults\]=useState\(\[\]\)/);
  assert.match(page,/searchGalaxyRows\(available,term/);
  assert.match(page,/selectLocSearchScopes\(\)/);
  assert.match(page,/onSubmit=\{runSearch\}/);
  assert.match(page,/aria-label=\{t\('leftTitle'\)\}/);
  assert.match(page,/aria-label=\{t\('rightTitle'\)\}/);
  assert.match(page,/RequestRef\.current/);
  assert.match(page,/selectGalaxyIdentity\(scope,item\.uid/);
  assert.match(page,/galaxyInterNetEdges\(detail/);
  assert.match(page,/searchRelationGroups\(detail/);
  assert.match(page,/knowledgeGlobePositions/);
  assert.match(page,/mode==='3d'/);
  assert.match(page,/family="source"/);
  assert.match(page,/externalRows\.map/);
  assert.match(page,/relationRows\.map/);
});

test('Knowledge Globe graph projects every node in both 2D and draggable 3D modes',()=>{
  const graph={
    nodes:[
      {id:'root',kind:'root',label:'Article'},
      {id:'branch:relation',kind:'branch',label:'Articles'},
      {id:'branch:time',kind:'branch',label:'Time'},
      {id:'relation:source_id:ABCDEFGH',kind:'leaf',label:'Previous article'},
      {id:'relation:target_id:12345678',kind:'leaf',label:'Related article'},
      {id:'time:date',kind:'leaf',label:'2026-12-05'}
    ],
    edges:[
      {id:'root>branch:relation',from:'root',to:'branch:relation'},
      {id:'root>branch:time',from:'root',to:'branch:time'},
      {id:'branch:relation>source',from:'branch:relation',to:'relation:source_id:ABCDEFGH'},
      {id:'branch:relation>target',from:'branch:relation',to:'relation:target_id:12345678'},
      {id:'branch:time>date',from:'branch:time',to:'time:date'}
    ]
  };
  for(const mode of ['2d','3d']){
    const positions=knowledgeGlobePositions(graph,{mode,yaw:.25,pitch:.1});
    assert.equal(positions.size,graph.nodes.length);
    for(const node of graph.nodes){
      const point=positions.get(node.id);
      assert.ok(point,'missing position for '+node.id);
      assert.ok(Number.isFinite(point.x)&&Number.isFinite(point.y));
      assert.ok(Number.isFinite(point.scale)&&point.scale>0);
      assert.ok(point.opacity>=0&&point.opacity<=1);
    }
    assert.notDeepEqual(positions.get('root'),positions.get('branch:relation'));
  }
  const front=knowledgeGlobePositions(graph,{mode:'3d',yaw:0,pitch:0});
  const turned=knowledgeGlobePositions(graph,{mode:'3d',yaw:1.1,pitch:.2});
  assert.notDeepEqual(front.get('branch:relation'),turned.get('branch:relation'));
});

test('core test command includes the Knowledge Globe regression test',async()=>{
  const pkg=JSON.parse(await source('package.json'));
  assert.match(pkg.scripts['test:core'],/tests\/loc-knowledge-globe-settings\.test\.mjs/);
});
