'use client';
import {Component,lazy,Suspense,useCallback,useRef,useState} from 'react';
import {useAsyncResource} from '../../../packages/zenstack/client-queries';
import {TRACE_SCOPES,readTraceData,traceKey} from '../../modular/features/trace/trace-data';
import SpaceLucusTree from './SpaceLucusTree';
const TraceManagementPanel=lazy(()=>import('./TraceManagement'));
const RouteManager=lazy(()=>import('./RouteManager'));

// A failed editor must not remove the already loaded hierarchy or Hero.
// Selecting another record creates a new boundary and editor instance.
class SpatialEditorBoundary extends Component{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(error){
    console.error('[LOC spatial editor]',{type:String(error?.name||'Error')});
  }
  render(){
    if(this.state.failed)return <p role="alert" className="scope-status scope-error">
      空間定錨編輯器暫時無法顯示，請重新選擇紀錄。
    </p>;
    return this.props.children;
  }
}

// Shared browser only; Point, Path and Trace still own their existing Save,
// route sequencing, line segments, map picker, and write permission checks.
export default function UnifiedSpatialManagement({scopeId,initialType='point',initialRecordUid=''}){
  const [selected,setSelected]=useState({type:initialType,uid:initialRecordUid||'',serial:0,context:null,open:Boolean(initialRecordUid)||initialType!=='point'});
  const leaveGuard=useRef(null);
  const registerLeave=useCallback(fn=>{leaveGuard.current=fn;},[]);
  const query=useAsyncResource(traceKey(scopeId,{includeHidden:true}),
    ()=>readTraceData(scopeId,{includeHidden:true}),{
      enabled:TRACE_SCOPES.includes(scopeId),revalidateOnFocus:false,revalidateOnReconnect:false
    });
  const pick=useCallback((type,uid='',context=null)=>{
    if(uid&&selected.open&&selected.uid===uid&&selected.type===type){
      setSelected(current=>({...current,context}));
      return;
    }
    if(leaveGuard.current&&!leaveGuard.current())return;
    leaveGuard.current=null;
    setSelected(current=>({type,uid,context,open:true,serial:current.serial+1}));
  },[selected.open,selected.uid,selected.type]);
  if(query.error)return <p role="alert" className="scope-status scope-error">{String(query.error.message||query.error)}</p>;
  if(query.isPending||!query.data)return <section className="loc-unified-spatial-manager" aria-busy="true" aria-label="空間定錨管理">
    <div className="scope-culture-record-browser"><h3>空間定錨列表</h3><p className="scope-status" role="status">正在載入空間定錨列表…</p></div>
    <div className="loc-progressive-river-frame"><span>空間資料與地圖</span><div className="loc-progressive-river-axis" aria-hidden="true"/></div>
  </section>;
  const spatial=query.data,route=selected.type==='path'||selected.type==='trace';
  return <SpaceLucusTree spatial={spatial} scopeId={scopeId}
    value={selected.uid?selected.type+':'+selected.uid:''} context={selected.context} onSelect={pick}
    onCreate={type=>pick(type)} className="loc-unified-spatial-manager">
    {selected.open?<SpatialEditorBoundary key={scopeId+':'+selected.serial}>
      <Suspense fallback={<p className="scope-status" role="status">正在載入編輯器…</p>}>
    {route?<RouteManager key={scopeId+':'+selected.type+':'+selected.uid+':'+selected.serial}
      scopeId={scopeId} mode="all" treeMode selectedRecordUid={selected.uid}
      initialType={selected.type} spatialData={spatial} reloadSpatial={()=>query.mutate()}
      onRegisterLeave={registerLeave} onRemoved={()=>setSelected(old=>({type:'point',uid:'',serial:old.serial+1,context:null,open:false}))}/>:<TraceManagementPanel
      key={scopeId+':point:'+selected.uid+':'+selected.serial}
      scopeId={scopeId} mode="lucus" embedded selectedUid={selected.uid}
      spatialData={spatial} reloadSpatial={()=>query.mutate()} onRegisterLeave={registerLeave}/>}
      </Suspense>
    </SpatialEditorBoundary>:null}
  </SpaceLucusTree>;
}
