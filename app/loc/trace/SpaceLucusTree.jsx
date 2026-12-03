'use client';

import {useMemo} from 'react';
import LucusHierarchyPicker from '../../modular/features/LucusHierarchyPicker';
import {resolveSpaceSelection} from './space-selection.mjs';
import {spaceRecordHierarchy} from './space-record-hierarchy.mjs';

const uid=row=>String(row?.uid||'');
const name=row=>String(row?.title||row?.uid||'未命名紀錄');
const pointLabel=row=>[name(row),row?.postal_address||'',uid(row)].filter(Boolean).join('｜');

export default function SpaceLucusTree({
  spatial,scopeId,value='',context=null,disabled=false,onSelect,onCreate,children=null,
  className='loc-unified-spatial-manager'
}){
  const hierarchy=useMemo(()=>spaceRecordHierarchy(spatial,scopeId),[spatial,scopeId]);
  const {
    selectedType,selectedUid,selectedTrace,selectedPath,selectedDirectPoint,
    unclassifiedSelected,activeTrace
  }=resolveSpaceSelection(hierarchy,value,context);
  const pathBranches=activeTrace?.paths||
    (unclassifiedSelected?hierarchy.unclassifiedPaths:[]);
  const directPoints=activeTrace?.directPoints||
    (unclassifiedSelected?hierarchy.unclassifiedPoints:[]);
  const directBranchId=unclassifiedSelected?'__unclassified_points__':'__direct_points__';
  const secondaryItems=[
    ...pathBranches.map(branch=>({
      id:uid(branch.row),label:name(branch.row)+(branch.row.invisible?'（已隱藏）':''),
      meta:branch.points.length+' 個地點',
      searchText:[name(branch.row),uid(branch.row),...branch.points.map(pointLabel)].join(' ')
    })),
    ...(directPoints.length?[{
      id:directBranchId,
      label:unclassifiedSelected?'未歸屬地點':'直接地點',
      meta:directPoints.length+' 個地點',
      searchText:[unclassifiedSelected?'未歸屬地點':'直接地點',...directPoints.map(pointLabel)].join(' ')
    }]:[])
  ];
  const selectedSecondary=selectedPath?uid(selectedPath.row):
    selectedDirectPoint||selectedType==='point'&&unclassifiedSelected?directBranchId:'';
  const detailRows=selectedPath?.points||
    (selectedDirectPoint||selectedType==='trace'?directPoints:
      (unclassifiedSelected&&selectedType==='point'?hierarchy.unclassifiedPoints:[]));
  const detailItems=detailRows.map(row=>({
    id:uid(row),label:name(row)+(row.invisible?'（已隱藏）':''),
    meta:row.postal_address||'',
    searchText:pointLabel(row)
  }));
  const hasUnclassified=Boolean(hierarchy.unclassifiedPaths.length||hierarchy.unclassifiedPoints.length);
  const primaryItems=[
    ...hierarchy.traces.map(group=>({
      id:uid(group.row),label:name(group.row)+(group.row.invisible?'（已隱藏）':''),
      meta:group.paths.length+' 條路徑 · '+group.directPoints.length+' 個直接地點',
      searchText:[name(group.row),uid(group.row),...group.paths.flatMap(branch=>[
        name(branch.row),uid(branch.row),...branch.points.map(pointLabel)
      ]),...group.directPoints.map(pointLabel)].join(' ')
    })),
    ...(hasUnclassified?[{
      id:'__unclassified__',label:'未歸屬',
      meta:hierarchy.unclassifiedPaths.length+' 條路徑 · '+hierarchy.unclassifiedPoints.length+' 個地點',
      searchText:['未歸屬',...hierarchy.unclassifiedPaths.flatMap(branch=>[
        name(branch.row),...branch.points.map(pointLabel)
      ]),...hierarchy.unclassifiedPoints.map(pointLabel)].join(' ')
    }]:[])
  ];
  const selectedPrimary=selectedTrace?uid(selectedTrace.row):
    unclassifiedSelected?'__unclassified__':'';
  const choose=(type,id,primary,secondary='')=>onSelect?.(type,id,{primary,secondary});
  const create=type=>()=>onCreate?.(type);
  const levels=[
    {key:'trace',title:'痕跡',label:'選擇痕跡圖',placeholder:'選擇痕跡',
      count:hierarchy.traces.length,items:primaryItems,value:selectedPrimary,
      createLabel:'新增痕跡',onCreate:create('trace'),
      onSelect:id=>{
        if(id==='__unclassified__'){
          const path=hierarchy.unclassifiedPaths[0];
          const first=uid(path?.row)||uid(hierarchy.unclassifiedPoints[0]);
          if(first)choose(path?'path':'point',first,id,path?uid(path.row):'__unclassified_points__');
        }else choose('trace',id,id);
      }},
    {key:'path',title:'路徑',label:'選擇路徑圖',placeholder:'選擇路徑',
      items:[...(activeTrace?[{id:'__trace__',label:'整個痕跡圖'}]:[]),...secondaryItems],
      count:secondaryItems.length,value:selectedType==='trace'?'__trace__':selectedSecondary,
      disabled:!activeTrace&&!unclassifiedSelected,createLabel:'新增路徑',onCreate:create('path'),
      onSelect:id=>{
        if(id==='__trace__'){if(activeTrace)choose('trace',uid(activeTrace.row),selectedPrimary);}
        else if(id===directBranchId){
          const first=uid(directPoints[0]);
          if(first)choose('point',first,selectedPrimary,id);
        }else choose('path',id,selectedPrimary,id);
      }},
    {key:'point',title:'地點',label:'選擇空間定錨點',placeholder:'選擇地點',
      items:detailItems,value:selectedType==='point'?selectedUid:'',
      disabled:!detailItems.length,createLabel:'新增地點',onCreate:create('point'),
      format:item=>[item.label,item.meta].filter(Boolean).join('｜'),
      onSelect:id=>choose('point',id,selectedPrimary,
        selectedSecondary||directBranchId)}
  ];
  return <LucusHierarchyPicker className={['loc-space-lucus-tree',className].filter(Boolean).join(' ')}
    label="空間定錨階層管理" searchLabel="搜尋痕跡、路徑與地點"
    placeholder="輸入名稱、地址或 UID" disabled={disabled}
    levels={levels}>{children}</LucusHierarchyPicker>;
}
