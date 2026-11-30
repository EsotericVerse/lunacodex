// Resolve the presentation branch, not a persisted parent relationship.
const uid=row=>String(row?.uid||'');
export function resolveSpaceSelection(hierarchy,value='',context=null){
  const [selectedType='',selectedUid='']=String(value||'').split(':',2);
  const traces=hierarchy.traces;
  const orphans=hierarchy.unclassifiedPaths;
  const orphanPoints=hierarchy.unclassifiedPoints;
  const unclassified='__unclassified__';
  const branchPoints=(branch,id)=>branch.points.some(row=>uid(row)===id);
  const groups=[...traces.map(trace=>({trace,paths:trace.paths,direct:trace.directPoints})),
    {trace:null,paths:orphans,direct:orphanPoints}];
  const match=(group,secondary='')=>{
    if(selectedType==='trace')return uid(group.trace?.row)===selectedUid&&group.trace
      ?{group,path:null,direct:false}:null;
    if(selectedType==='path'){
      const path=group.paths.find(branch=>uid(branch.row)===selectedUid);
      return path?{group,path,direct:false}:null;
    }
    if(selectedType==='point'){
      if(secondary==='__direct_points__'||secondary==='__unclassified_points__')
        return group.direct.some(row=>uid(row)===selectedUid)?{group,path:null,direct:true}:null;
      const path=group.paths.find(branch=>(!secondary||uid(branch.row)===secondary)&&branchPoints(branch,selectedUid));
      if(path)return {group,path,direct:false};
      if(!secondary&&group.direct.some(row=>uid(row)===selectedUid))return {group,path:null,direct:true};
    }
    return null;
  };
  const hinted=groups.find(group=>(group.trace?uid(group.trace.row):unclassified)===context?.primary);
  const selection=(hinted&&match(hinted,context?.secondary))||groups.map(group=>match(group)).find(Boolean)||null;
  const selectedTrace=selection?.group.trace||null;
  const selectedPath=selection?.path||null;
  const selectedDirectPoint=Boolean(selection?.direct);
  const unclassifiedSelected=Boolean(selection&&!selectedTrace)||
    (!selection&&!traces.length&&Boolean(orphans.length||orphanPoints.length));
  const activeTrace=selectedTrace||(!unclassifiedSelected?traces[0]||null:null);
  return {selectedType,selectedUid,selectedTrace,selectedPath,selectedDirectPoint,unclassifiedSelected,activeTrace};
}
