'use client';

import {useMemo,useState} from 'react';
import LucusHierarchyPicker from './LucusHierarchyPicker';
import {timeRecordHierarchy} from '../../loc/culture/time-record-hierarchy-options.mjs';

const uid=row=>String(row?.uid||'');
const title=row=>String(row?.title||row?.uid||'未命名紀錄');
const date=row=>String(row?.address||row?.attr?.date||'').slice(0,10);
const dateLabel=row=>[date(row),title(row)].filter(Boolean).join('｜');

export default function TimeLucusTree({
  rows=[],value='',disabled=false,onSelect,onCreate,children=null
}){
  const hierarchy=useMemo(()=>timeRecordHierarchy(rows),[rows]);
  const [context,setContext]=useState(null);
  const choose=(id,branch)=>{
    if(String(id)===String(value)||onSelect?.(id)!==false)setContext({...branch,uid:id});
  };
  const create=type=>()=>{if(onCreate?.(type)!==false)setContext(null);};
  const selectedRow=rows.find(row=>uid(row)===String(value||''))||null;
  const selectedType=selectedRow?.type==='date'?'lucus':selectedRow?.type||'';
  const findEraForPeriod=periodUid=>hierarchy.eras.find(group=>
    group.periods.some(branch=>uid(branch.row)===periodUid))||null;
  const findPeriodForDate=(groups,dateUid)=>groups.flatMap(group=>group.periods)
    .find(branch=>branch.dates.some(row=>uid(row)===dateUid))||null;
  const hinted=context?.uid===uid(selectedRow)?context:null;
  const hintedEra=hierarchy.eras.find(group=>uid(group.row)===hinted?.primary);
  const hintedBranches=hinted?.primary==='__unclassified__'
    ?hierarchy.unclassifiedPeriods:hintedEra?.periods||[];
  const hintedPeriod=hintedBranches.find(branch=>uid(branch.row)===hinted?.secondary&&
    (selectedType==='period'?uid(branch.row)===uid(selectedRow):
      selectedType==='lucus'&&branch.dates.some(row=>uid(row)===uid(selectedRow))));
  const selectedPeriod=hintedPeriod||(selectedType==='period'
    ?hierarchy.eras.flatMap(group=>group.periods).find(branch=>uid(branch.row)===uid(selectedRow))
      ||hierarchy.unclassifiedPeriods.find(branch=>uid(branch.row)===uid(selectedRow))
    :selectedType==='lucus'
      ?findPeriodForDate(hierarchy.eras,uid(selectedRow))
        ||findPeriodForDate([{periods:hierarchy.unclassifiedPeriods}],uid(selectedRow))
      :null);
  const selectedEra=selectedType==='era'
    ?hierarchy.eras.find(group=>uid(group.row)===uid(selectedRow))
    :hintedPeriod?hintedEra||null:
      selectedPeriod?findEraForPeriod(uid(selectedPeriod.row)):null;
  const hasUnclassified=Boolean(hierarchy.unclassifiedPeriods.length||hierarchy.unclassifiedDates.length);
  const unclassifiedSelected=Boolean(selectedRow&&!selectedEra)||
    (!selectedRow&&!hierarchy.eras.length&&hasUnclassified);
  const activeEra=selectedEra||(!selectedRow?hierarchy.eras[0]||null:null);
  const periodBranches=activeEra?.periods||
    (unclassifiedSelected?hierarchy.unclassifiedPeriods:[]);
  const dateBranchId='__unclassified_dates__';
  const secondaryItems=[
    ...periodBranches.map(branch=>({
      id:uid(branch.row),label:title(branch.row),
      meta:branch.dates.length+' 個日期定錨點',
      searchText:[title(branch.row),...branch.dates.map(dateLabel)].join(' ')
    })),
    ...(!activeEra&&unclassifiedSelected&&hierarchy.unclassifiedDates.length?[{
      id:dateBranchId,label:'未歸屬時間定錨',
      meta:hierarchy.unclassifiedDates.length+' 個日期',
      searchText:['未歸屬時間定錨',...hierarchy.unclassifiedDates.map(dateLabel)].join(' ')
    }]:[])
  ];
  const selectedUnclassifiedDates=selectedType==='lucus'&&!selectedPeriod;
  const selectedSecondary=selectedPeriod?uid(selectedPeriod.row):
    selectedUnclassifiedDates?dateBranchId:'';
  const detailRows=selectedType==='lucus'
    ?selectedPeriod?.dates||hierarchy.unclassifiedDates
    :selectedType==='period'?selectedPeriod?.dates||[]:[];
  const detailItems=detailRows.map(row=>({
    id:uid(row),label:title(row),meta:date(row),
    searchText:dateLabel(row)
  }));
  const primaryItems=[
    ...hierarchy.eras.map(group=>({
      id:uid(group.row),label:title(group.row),
      meta:group.periods.length+' 個期間',
      searchText:[title(group.row),...group.periods.flatMap(branch=>[
        title(branch.row),...branch.dates.map(dateLabel)
      ])].join(' ')
    })),
    ...(hasUnclassified?[{
      id:'__unclassified__',label:'未分類',
      meta:hierarchy.unclassifiedPeriods.length+' 個期間 · '+hierarchy.unclassifiedDates.length+' 個定錨點',
      searchText:['未分類',...hierarchy.unclassifiedPeriods.flatMap(branch=>[
        title(branch.row),...branch.dates.map(dateLabel)
      ]),...hierarchy.unclassifiedDates.map(dateLabel)].join(' ')
    }]:[])
  ];
  const selectedPrimary=selectedEra?uid(selectedEra.row):
    unclassifiedSelected?'__unclassified__':(!selectedRow?uid(hierarchy.eras[0]?.row):'');
  const levels=[
    {key:'era',title:'時代',label:'選擇時代',count:hierarchy.eras.length,
      items:primaryItems,value:selectedPrimary,createLabel:'新增時代',onCreate:create('era'),
      onSelect:id=>{
        if(id==='__unclassified__'){
          const period=hierarchy.unclassifiedPeriods[0];
          const first=uid(period?.row)||uid(hierarchy.unclassifiedDates[0]);
          if(first)choose(first,{primary:id,secondary:period?uid(period.row):dateBranchId});
        }else choose(id,{primary:id});
      }},
    {key:'period',title:'期間',label:'選擇期間',
      items:[...(activeEra?[{id:'__era__',label:'整個時代'}]:[]),...secondaryItems],
      count:secondaryItems.length,value:selectedType==='era'?'__era__':selectedSecondary,
      disabled:!activeEra&&!unclassifiedSelected,createLabel:'新增期間',onCreate:create('period'),
      onSelect:id=>{
        if(id==='__era__'){if(activeEra)choose(uid(activeEra.row),{primary:selectedPrimary});}
        else if(id===dateBranchId){
          const first=uid(hierarchy.unclassifiedDates[0]);
          if(first)choose(first,{primary:selectedPrimary,secondary:id});
        }else choose(id,{primary:selectedPrimary,secondary:id});
      }},
    {key:'date',title:'時間定錨點',label:'選擇日期定錨點',placeholder:'選擇時間定錨點',
      items:detailItems,value:selectedType==='lucus'?uid(selectedRow):'',
      disabled:!detailItems.length,createLabel:'新增時間定錨點',onCreate:create('lucus'),
      format:item=>[item.meta,item.label].filter(Boolean).join('｜'),
      onSelect:id=>choose(id,{primary:selectedPrimary,secondary:selectedSecondary})}
  ];
  return <LucusHierarchyPicker className="loc-time-lucus-tree" label="時間定錨階層管理"
    searchLabel="搜尋時代、期間與時間定錨點" placeholder="輸入名稱或日期"
    disabled={disabled} levels={levels}>{children}</LucusHierarchyPicker>;
}
