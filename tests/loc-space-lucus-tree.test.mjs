import test from 'node:test';
import assert from 'node:assert/strict';
import {spaceRecordHierarchy} from '../app/loc/trace/space-record-hierarchy.mjs';

const scope='lo3rwang';
const point=(uid)=>({uid,title:uid,source_scope:scope,trace_type:'space_lucus'});
const path=(uid,items)=>({uid,title:uid,source_scope:scope,trace_type:'path',
  lucus_list:items,route_list:{routes:[]}});
const trace=(uid,routes,items=[])=>({uid,title:uid,source_scope:scope,
  trace_type:'trace',lucus_list:items,route_list:{routes,segments:[]}});

test('Scope boundary and invalid references cannot connect spatial branches',()=>{
  const spatial={lucus:[point('POINT001'),{
    ...point('POINT002'),source_scope:'other_scope'}],
    maps:[trace('TRACE001',['PATH0001']),{
      ...path('PATH0001',['POINT002']),source_scope:'other_scope'}]};
  const tree=spaceRecordHierarchy(spatial,scope);
  assert.deepEqual(tree.traces[0].paths,[]);
  assert.deepEqual(tree.unclassifiedPoints.map(x=>x.uid),['POINT001']);
});


import {resolveSpaceSelection} from '../app/loc/trace/space-selection.mjs';

test('shared Path keeps its selected Trace and ordered Points',()=>{
  const tree=spaceRecordHierarchy({lucus:[point('POINT001'),point('POINT002')],
    maps:[trace('TRACE001',['PATH0001']),trace('TRACE002',['PATH0001']),
      path('PATH0001',['POINT002','POINT001'])]},scope);
  const selected=resolveSpaceSelection(tree,'point:POINT001',{primary:'TRACE002',secondary:'PATH0001'});
  assert.equal(selected.selectedTrace.row.uid,'TRACE002');
  assert.deepEqual(selected.selectedPath.points.map(row=>row.uid),['POINT002','POINT001']);
});

test('direct and orphan branches are not converted into unrelated Path membership',()=>{
  const tree=spaceRecordHierarchy({lucus:[point('POINT001'),point('POINT002'),point('POINT003')],
    maps:[trace('TRACE001',['PATH0001'],['POINT001','POINT002']),
      path('PATH0001',['POINT001']),path('PATH0002',['POINT002'])]},scope);
  const direct=resolveSpaceSelection(tree,'point:POINT002',{primary:'TRACE001',secondary:'__direct_points__'});
  assert.equal(direct.selectedDirectPoint,true);
  assert.equal(direct.selectedPath,null);
  const orphan=resolveSpaceSelection(tree,'point:POINT002',{primary:'__unclassified__',secondary:'PATH0002'});
  assert.equal(orphan.unclassifiedSelected,true);
  assert.equal(orphan.selectedPath.row.uid,'PATH0002');
  assert.deepEqual(tree.unclassifiedPoints.map(row=>row.uid),['POINT003']);
});

test('invalid context falls back to an actual saved branch; absent collections are safe',()=>{
  const tree=spaceRecordHierarchy({lucus:[point('POINT001')],
    maps:[trace('TRACE001',['PATH0001']),path('PATH0001',['POINT001'])]},scope);
  const selected=resolveSpaceSelection(tree,'point:POINT001',{primary:'MISSING',secondary:'MISSING'});
  assert.equal(selected.selectedTrace.row.uid,'TRACE001');
  assert.equal(selected.selectedPath.row.uid,'PATH0001');
  assert.deepEqual(spaceRecordHierarchy(null,scope),{traces:[],unclassifiedPaths:[],unclassifiedPoints:[]});
});

test('initial list selection stays empty until a Trace or unclassified branch is picked',()=>{
  const tree=spaceRecordHierarchy({lucus:[point('POINT001')],maps:[trace('TRACE001',[])]},scope);
  const selected=resolveSpaceSelection(tree);
  assert.equal(selected.activeTrace,null);
  assert.equal(selected.unclassifiedSelected,false);
});
