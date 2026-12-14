'use client';
import FieldText from '../../../i18n/FieldText';
import {useUiLocale,useUiSection} from '../../../i18n/ui-locale';
import {translateUiField} from '../../../i18n/ui-copy';

import {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {DataSet} from 'vis-data/esnext';
import {Timeline} from 'vis-timeline/esnext';
import {AnimatePresence,motion,useReducedMotion} from 'motion/react';
import {CultureTimelineModel} from './culture-timeline-model';
import {visualKeyColor,TERRITORY_STOPS,territoryLegendColor} from '../../visual-palette.mjs';
import {cultureEraVisuals,paintCultureRows} from './era-visuals.mjs';
import {timelinePainted} from './timeline-paint-health.mjs';
import useDefaultTimeUnit from '../../../loc/preferences/use-default-time-unit';

// Stable defaults matter: an inline [] or {} used as a hook dependency
// would destroy and recreate vis-timeline after setReady() on each render.
const EMPTY_ITEMS=Object.freeze([]);
const EMPTY_FOCUS=Object.freeze({});
const EMPTY_HIDDEN_DATES=Object.freeze([]);
const EMPTY_EXTRA_GROUPS=Object.freeze([]);
const EMPTY_ERA_COLORS=new Map();
const EMPTY_ERA_VISUALS=Object.freeze({colors:EMPTY_ERA_COLORS,backgrounds:EMPTY_ITEMS});
function defaultTimelineLabel(item,index){
  return item?.display_label||item?.name||item?.title||item?.period||'項目 '+(index+1);
}

function timelineRows(items,labelOf,focus,labels={}){
  const source=Array.isArray(items)?items:[];
  const focusTerms=[focus?.identity,focus?.period,focus?.lucus].filter(Boolean).map(String);
  // Avoid 5× temporary arrays and spread arguments for long source rivers.
  // A multi-year era can contain thousands of dense daily buckets.
  const today=Date.parse(new Date().toISOString().slice(0,10));
  let domainStart=Infinity,domainEnd=today;
  for(const item of source){
    for(const value of [item?.start_date,item?.active_from,item?.date,
      item?.end_date,item?.active_until]){
      const time=Date.parse(value||'');
      if(!Number.isFinite(time))continue;
      if(time<domainStart)domainStart=time;
      if(time>domainEnd)domainEnd=time;
    }
  }
  if(!Number.isFinite(domainStart))domainStart=today;
  return source.flatMap((item,index)=>{
    const rawStart=item?.start_date||item?.active_from||item?.date;
    const rawEnd=item?.end_date||item?.active_until;
    const openStart=Boolean(item?.open_start);
    const openEnd=Boolean(item?.open_end);
    const parsedStart=Date.parse(rawStart||'');
    const parsedEnd=Date.parse(rawEnd||'');
    const start=Number.isFinite(parsedStart)?rawStart:(openStart&&Number.isFinite(parsedEnd)?new Date(domainStart).toISOString().slice(0,10):null);
    if(!start||Number.isNaN(Date.parse(start)))return [];
    let end=Number.isFinite(parsedEnd)&&parsedEnd>Date.parse(start)?rawEnd:null;
    const densityRatio=Number(item?.global_density_ratio)>0?Number(item.global_density_ratio):Number(item?.density_ratio)||0;
    if(!end&&densityRatio>0){
      const next=new Date(Date.parse(start));
      next.setUTCDate(next.getUTCDate()+1);
      end=next.toISOString().slice(0,10);
    }
    if(!end&&openEnd&&domainEnd>Date.parse(start))end=new Date(domainEnd).toISOString().slice(0,10);
    const candidateValues=[
      item?.era_id,item?.period_id,item?.version,item?.id,item?.period,item?.name,item?.title,
      item?.lucus_id,item?.lucus_role,item?.lucus_type
    ].filter(Boolean).map(String);
    const focused=focusTerms.some(term=>candidateValues.includes(term));
    const group=item?.group_key||item?.group_label||item?.scope_id||'';
    const groupContent=item?.group_label||group;
    const groupOrder=Number.isFinite(Number(item?.group_order))?Number(item.group_order):null;
    const ratio=densityRatio;
    const density=ratio>0?CultureTimelineModel.densityStyleForRatio(ratio):CultureTimelineModel.densityStyleForCount(item?.item_count);
    const classes=[
      String(item?.className||item?.class_name||'').trim(),
      focused?'scope-period-timeline-focus':'',
      density?'scope-period-density':''
    ].filter(Boolean).join(' ');
    const densityCount=Math.max(0,Number(item?.item_count)||0);
    let densityColorIndex=0;
    for(let stop=0;stop<TERRITORY_STOPS.length;stop++)
      if(densityCount>=TERRITORY_STOPS[stop][0])densityColorIndex=stop;
    const laneColor=density?territoryLegendColor(densityColorIndex)
      :group?visualKeyColor(group):'var(--loc-accent)';
    const densityStyle=density
      ?'--culture-lane-color:'+laneColor+';--culture-density:'+Math.max(.08,Math.min(1,ratio||Math.min(1,Number(item?.item_count||0)/100)))+';height:'+(8+Math.round(Math.max(.08,Math.min(1,ratio||0))*20))+'px;background:linear-gradient(105deg,color-mix(in srgb,var(--culture-lane-color) '+Math.round((.2+density.glow*.62)*100)+'%,var(--loc-panel)),color-mix(in srgb,var(--culture-lane-color) '+Math.round((.1+density.glow*.34)*100)+'%,var(--loc-panel)));border-color:color-mix(in srgb,var(--culture-lane-color) '+Math.round((.44+density.glow*.48)*100)+'%,var(--loc-line));border-inline-start:3px solid var(--culture-lane-color);color:var(--loc-text);filter:saturate(1.14) brightness('+density.brightness+');box-shadow:0 0 '+density.blur+' color-mix(in srgb,var(--culture-lane-color) '+Math.round(density.glow*100)+'%,transparent);'
      :'';
    return [{
      id:String(item?.id||item?.entry_id||item?.era_id||item?.period_id||item?.version||index),
      content:labelOf(item,index),
      title:[
        item?.title,item?.description,item?.milestone,item?.lucus_role,item?.lucus_type,
        openStart?labels.openStart:'',openEnd?labels.openEnd:'',
        
        item?.is_primary_lucus?labels.primaryLucus:'',item?.is_rc_zone?labels.rcZone:''
      ].filter(Boolean).join(' · '),
      start,
      recordId:String(item?.uid||item?.recordId||''),
      resourceId:String(item?.uid||''),
      scopeId:String(item?.scope_id||''),
      entryType:String(item?.entry_type||''),
      period:String(item?.period||''),
      runeCount:Number(item?.rune_count||0),
      workCount:Number(item?.item_count||0),
      openStart,openEnd,
      raw:item,
      ...(group?{group:String(group),groupContent:String(groupContent),groupOrder}:{}),
      ...(end?{end,type:'range'}:{type:'point'}),
      ...(classes?{className:classes}:{}),
      ...((densityStyle||item?.style)?{style:String(item?.style||'')+densityStyle}:{})
    }];
  });
}

function groupLabel(id){return String(id||'');}
function dateLabel(value){
  const formatted=CultureTimelineModel.formatCultureDateTime(value);
  return formatted.length>=10?formatted.slice(0,10):formatted;
}
function settle(handler,item,row,callback,defaultValue=null){
  if(!handler){callback(defaultValue);return;}
  Promise.resolve(handler(item,row)).then(result=>{
    if(result===true)callback(item);
    else callback(result||null);
  }).catch(()=>callback(null));
}


// Generate labels as vis-timeline group content; handlers always read the
// latest callbacks. This is shared by initial mount and in-place expansion.
function makeTimelineGroups(rows,extraGroups,hasTimeKinds,editable,labels,onGroupToggleRef,onGroupSelectRef){
      const timeGroupLabels={lucus:labels.lucus,event:labels.event,period:labels.period};
      const standardTimeKinds=Object.keys(timeGroupLabels);
      const membersByGroup=new Map();
      for(const row of rows){
        if(!row.group)continue;
        if(!membersByGroup.has(row.group))membersByGroup.set(row.group,[]);
        membersByGroup.get(row.group).push(row);
      }
      const foundGroups=[...membersByGroup.keys()];
      const additionalGroups=new Map(extraGroups.filter(group=>group?.id).map(group=>[String(group.id),group]));
      const ordinaryGroupIds=hasTimeKinds
        ?[...standardTimeKinds.filter(kind=>!editable||foundGroups.includes('kind:'+kind)).map(kind=>'kind:'+kind),...foundGroups.filter(id=>!String(id).startsWith('kind:'))]
        :foundGroups;
      const groupIds=[...new Set([...ordinaryGroupIds,...additionalGroups.keys()])];
      return groupIds.map((id,index)=>{
        const members=membersByGroup.get(id)||EMPTY_ITEMS;
        const explicit=members.map(row=>row.groupOrder).filter(Number.isFinite);
        const kind=String(id).startsWith('kind:')?String(id).slice(5):'';
        const defaultOrder=standardTimeKinds.indexOf(kind);
        const extra=additionalGroups.get(id);
        const label=extra?.label||members.find(row=>row.groupContent)?.groupContent||timeGroupLabels[kind]||groupLabel(id);
        const depth=Math.max(0,Math.min(3,Number(extra?.depth)||0));
        let content=label;
        if(extra?.collapsible||extra?.selectable){
          const makeOpenButton=()=>{
            const open=document.createElement('button');
            open.type='button';open.className='scope-river-article-open';
            open.dataset.cultureAction='open-articles';
            open.textContent='⌄';open.setAttribute('aria-label','開啟'+label+'文章列表');
            open.addEventListener('click',event=>{
              event.stopPropagation();onGroupSelectRef.current?.(id);
            });
            return open;
          };
          if(extra.collapsible){
            const action=document.createElement('span');
            action.className='scope-river-group-action'+(extra.selectable?' scope-river-group-action--expandable':'');
            const button=document.createElement('button');
            button.type='button';button.className='scope-river-group-button';
            button.dataset.cultureAction='expand-source';
            // SiteLucus depth is visible even if a parent has one child.
            // Indentation is local to the Source river's extraGroups only.
            if(depth>0)button.style.paddingInlineStart=depth*1.1+'rem';
            button.textContent=(extra.expanded?'−  ':'＋  ')+label;
            button.setAttribute('aria-label',(extra.expanded?'收合':'展開')+label);
            button.setAttribute('aria-expanded',String(Boolean(extra.expanded)));
            button.addEventListener('click',event=>{
              event.stopPropagation();
              onGroupToggleRef.current?.(id);
            });
            action.append(button);
            if(extra.selectable)action.append(makeOpenButton());
            content=action;
          }else{
            const action=document.createElement('span');
            action.className='scope-river-group-action';
            const text=document.createElement('span');
            text.className='scope-river-group-action__label';
            text.textContent=label;
            const open=makeOpenButton();
            action.append(text,open);
            content=action;
          }
        }else if(depth>0){
          const indented=document.createElement('span');
          indented.style.paddingInlineStart=depth*1.1+'rem';
          indented.textContent=label;
          content=indented;
        }
        return {
          id,
          content,
          order:Number.isFinite(extra?.order)?extra.order:explicit.length?Math.min(...explicit):defaultOrder>=0?defaultOrder:100+index,
          ...(extra?.className?{className:extra.className}:{})
        };
      });

}

/**
 * The authorized management query already supplies the complete Era/Period/
 * Date hierarchy. If the vis canvas has no measurable labels or items,
 * recover with an independently rendered time-axis instead of a blank panel.
 */
function TimeLucusRecovery({rows,groups,windowStart,windowEnd,onToggle,onSelect,
  eraColors=EMPTY_ERA_COLORS,eraBackgrounds=EMPTY_ITEMS}){
  const ordered=[...groups].sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0));
  const grouped=new Map();
  for(const item of rows){
    if(!grouped.has(item.group))grouped.set(item.group,[]);
    grouped.get(item.group).push(item);
  }
  // The initial fallback is part of first paint: do not spread thousands
  // of dates into Math.min/Math.max or allocate a second large temporary list.
  let earliest=Infinity,latest=-Infinity;
  for(const row of rows){
    for(const value of [row.start,row.end||row.start]){
      const date=Date.parse(value);
      if(!Number.isFinite(date))continue;
      if(date<earliest)earliest=date;
      if(date>latest)latest=date;
    }
  }
  const selectedStart=Date.parse(windowStart),selectedEnd=Date.parse(windowEnd);
  const from=Number.isFinite(selectedStart)?selectedStart:
    Number.isFinite(earliest)?earliest:0;
  const until=Number.isFinite(selectedEnd)&&selectedEnd>from?selectedEnd:
    Number.isFinite(latest)&&latest>from?latest:from+86400000;
  const span=Math.max(86400000,until-from);
  return <div className='scope-time-recovery-river' role='region' aria-label='時間定錨河道'>
    <div className='scope-time-recovery-axis'>
      <span>時代／期間／定錨點</span>
      <div>{[0,1,2,3,4].map(n=><time key={n} style={{left:n*25+'%'}}>
        {new Date(from+span*n/4).getUTCFullYear()}</time>)}</div>
    </div>
    {ordered.map(group=><div className='scope-time-recovery-row' key={group.id}>
      <div className='scope-time-recovery-label'>
        {group.collapsible?<button type='button'
          style={{paddingInlineStart:Math.max(0,Number(group.depth)||0)*1.1+'rem'}}
          aria-expanded={Boolean(group.expanded)} onClick={()=>onToggle?.(group.id)}>
          {group.expanded?'−':'＋'} {group.label}
        </button>:<span style={{paddingInlineStart:Math.max(0,Number(group.depth)||0)*1.1+'rem'}}>
          {group.label}</span>}
      </div>
      <div className='scope-time-recovery-track'>
        {eraBackgrounds.map(band=>{
          const bandStart=Date.parse(band.start),bandEnd=Date.parse(band.end);
          if(!Number.isFinite(bandStart)||!Number.isFinite(bandEnd)||bandEnd<=from||bandStart>=until)return null;
          const left=Math.max(0,Math.min(100,(Math.max(from,bandStart)-from)/span*100));
          const right=Math.max(left,Math.min(100,(Math.min(until,bandEnd)-from)/span*100));
          return <span key={band.id} className='scope-time-recovery-era-background'
            aria-hidden='true' style={{left:left+'%',width:Math.max(0,right-left)+'%',
              '--culture-era-color':band.color}}/>;
        })}
        {(grouped.get(group.id)||[]).map(item=>{
          const fromItem=Date.parse(item.start),toItem=Date.parse(item.end||item.start);
          if(!Number.isFinite(fromItem)||fromItem>until||toItem<from)return null;
          const left=Math.max(0,Math.min(100,(fromItem-from)/span*100));
          const right=Math.max(left,Math.min(100,(toItem-from)/span*100));
          const range=item.type==='range'&&right>left;
          const raw=item.raw||{};
          const colorKey=raw.entry_type==='era'?String(raw.scope_id||'')+':'+String(raw.uid||'')
            :raw.entry_type==='period'?String(raw.scope_id||'')+':'+String(raw.era_uid||''):'';
          const color=colorKey?eraColors.get(colorKey):'';
          const eraClass=['era','period'].includes(raw.entry_type)?' scope-era-'+raw.entry_type:'';
          const label=[item.title,item.start,item.end].filter(Boolean).join(' · ');
          return <button key={item.id} type='button'
            className={'scope-time-recovery-item'+(range?' is-range':'')+eraClass}
            style={{left:left+'%',...(range?{width:Math.max(.2,right-left)+'%'}:{}),
              ...(color?{'--culture-era-color':color}:{})}}
            title={label} aria-label={label}
            onClick={()=>onSelect?.(item)}>{range?'':'●'}</button>;
        })}
      </div>
    </div>)}
  </div>;
}

export default function CultureTimeline({
  items=EMPTY_ITEMS,
  eraRanges=EMPTY_ITEMS,
  labelOf=defaultTimelineLabel,
  focus=EMPTY_FOCUS,
  mode='period',
  onSelect=null,
  onTimeClick=null,
  editable=false,
  onAdd=null,
  onMove=null,
  onUpdate=null,
  onRemove=null,
  windowStart='',
  windowEnd='',
  boundaryStart='',
  boundaryEnd='',
  onBoundaryNavigate=null,
  onEraNavigate=null,
  eraNavigationDisabled=null,
  fixedMin='',
  fixedMax='',
  hiddenDates=EMPTY_HIDDEN_DATES,
  extraGroups=EMPTY_EXTRA_GROUPS,
  heightVariant='default',
  // The public Culture source river uses the library's natural content height
  // with a viewport cap; group count must never determine its container size.
  naturalSourceHeight=false,
  // Combined Culture layers may contain overlapping Era/Period intervals and
  // same-day lucus. Stacking is opt-in so other source timelines stay dense.
  stackItems=false,
  // The management-only Era browser has a bounded viewport. The whole
  // historical graph remains in memory, but only the chosen branch opens.
  compactHierarchy=false,
  // A LOC annual preview has a fixed time viewport; expanding groups is allowed.
  readOnlyViewport=false,
  onGroupToggle=null,
  onGroupSelect=null,
  lucusInsight=null,
  lucusLabels=null,
  onLucusClose=null,
  // Management editor must never leave a covering animation layer over vis.
  unfoldCurtain=true,
  onFirstPaint=null,
  // The compact management Era list can opt into the same real-range
  // background bands used by the public Culture river.
  paintEraBackground=false
}){
  useUiSection('uiExtra.cultureTimeline');
  const {locale,copy}=useUiLocale();
  const defaultTimeUnit=useDefaultTimeUnit();
  const reduceMotion=useReducedMotion();
  const labels=copy.uiExtra.cultureTimeline;
  const timelineLocale=locale==='zh-Hans'?'zh-cn':locale==='zh-Hant'?'zh-tw':locale;
  const t=text=>translateUiField(locale,text);
  const containerRef=useRef(null);
  const timelineRef=useRef(null);
  const timelineDataRef=useRef(null);
  const timelineGroupsRef=useRef(null);
  const timelineRowsByIdRef=useRef(new Map());
  const appliedHiddenDatesRef=useRef(hiddenDates);
  const doubleRiverWindowRef=useRef(null);
  const [selectedRowId,setSelectedRowId]=useState('');
  const [hoverInfo,setHoverInfo]=useState(null);
  const onSelectRef=useRef(onSelect);
  const onFirstPaintRef=useRef(onFirstPaint);
  const onGroupToggleRef=useRef(onGroupToggle);
  const onGroupSelectRef=useRef(onGroupSelect);
  const onTimeClickRef=useRef(onTimeClick);
  const onBoundaryNavigateRef=useRef(onBoundaryNavigate);
  const onEraNavigateRef=useRef(onEraNavigate);
  const onAddRef=useRef(onAdd);
  const onMoveRef=useRef(onMove);
  const onUpdateRef=useRef(onUpdate);
  const onRemoveRef=useRef(onRemove);
  const [ready,setReady]=useState(false);
  const [chartError,setChartError]=useState(false);
  const [tracePainted,setTracePainted]=useState(false);
  const [recoveryWindow,setRecoveryWindow]=useState(null);
  // A hidden/zero-count source group must not leave an item in vis-timeline:
  // otherwise the library may create an unlabeled row even after its group
  // was removed. Derive visible rows from the same group model as labels.
  const visibleItems=useMemo(()=>{
    if(heightVariant!=='double')return items;
    const visibleGroups=new Set(extraGroups.map(group=>String(group.id)));
    return items.filter(item=>{
      const kind=String(item?.entry_type||'');
      if(kind==='source_total'||kind==='source_group')
        return Number(item?.item_count)>0&&visibleGroups.has(String(item?.group_key||''));
      if(kind==='keyword_density')
        return Number(item?.item_count)>0&&Boolean(String(item?.group_label||'').trim());
      return true;
    });
  },[items,extraGroups,heightVariant]);
  const rows=useMemo(()=>timelineRows(visibleItems,(item,index)=>{
    // Management's left axis already names each Era/Period. Repeating each
    // title inside every non-contiguous interval makes the same collapsed Era
    // look like several stacked rows. Keep intervals and tooltips, not text.
    if(compactHierarchy&&(item?.entry_type==='era'||item?.entry_type==='period'))
      return '';
    return labelOf===defaultTimelineLabel
      ?item?.display_label||item?.name||item?.title||item?.period||labels.item+' '+(index+1)
      :labelOf(item,index);
  },focus,labels),[visibleItems,labelOf,focus,labels,compactHierarchy]);
  // Background items are paint-only; they never enter selection, group
  // hierarchy, fallback records or editing. Use the same Era palette on both rivers.
  const paintEraVisuals=!editable&&(!compactHierarchy||paintEraBackground);
  const eraVisuals=useMemo(()=>paintEraVisuals
    ?cultureEraVisuals(mode==='trace'?visibleItems:eraRanges):EMPTY_ERA_VISUALS,
    [visibleItems,eraRanges,mode,paintEraVisuals]);
  const paintRows=useMemo(()=>{
    if(editable||(compactHierarchy&&!paintEraBackground))return rows;
    const source=mode==='trace'?visibleItems:eraRanges;
    if(!source.length)return rows;
    return paintCultureRows(rows,eraVisuals);
  },[rows,visibleItems,eraRanges,mode,editable,compactHierarchy,paintEraBackground,eraVisuals]);
  // The chart-error fallback list is not used during a healthy render.
  // Avoid cloning and sorting thousands of buckets on every period switch.
  const fallbackRows=useMemo(()=>chartError
    ?[...rows].sort((a,b)=>String(b.start).localeCompare(String(a.start)))
    :EMPTY_ITEMS,[rows,chartError]);
  const selectedRow=useMemo(()=>rows.find(row=>row.id===selectedRowId)||null,[rows,selectedRowId]);
  const hoveredRow=hoverInfo?rows.find(row=>row.id===hoverInfo.id)||null:null;
  const hoverCardPosition=hoverInfo&&typeof window!=='undefined'?{
    left:Math.max(12,Math.min(hoverInfo.x+14,window.innerWidth-372)),
    top:Math.max(12,Math.min(hoverInfo.y+14,window.innerHeight-190))
  }:null;
  // Keep all camera geometry inside vis-timeline, not Motion; animation applies
  // only to explicit navigation, never to dragging, date edits, or first paint.
  const cameraAnimation=useMemo(()=>reduceMotion?false:{duration:240,easingFunction:'easeInOutQuad'},[reduceMotion]);
  const hasTimeKinds=mode==='overview'&&rows.some(row=>String(row.group||'').startsWith('kind:'));
  // Trace expand/collapse updates datasets in place to preserve pan, zoom
  // and touch position exactly like the lower numeric river.
  // Expanding a read-only LOC Scope preview updates the existing vis-timeline
  // dataset in place; never destroy/recreate the full chart per click.
  const preserveTimelineInstance=heightVariant==='double'||mode==='trace'||readOnlyViewport;
  const groupCount=Math.max(new Set([...rows.map(row=>row.group),...extraGroups.map(group=>group.id)].filter(Boolean)).size,hasTimeKinds&&!editable?4:0);
  const compactGroupCount=Math.max(1,groupCount||rows.length);
  // The double river must shrink after zero-count groups disappear.
  // A fixed 320px floor previously left a dark, empty band on 1–2 lanes.
  // Public Culture must grow in normal document flow: collapsed groups use
  // their natural height, and opening children adds real rows. The date axis
  // follows the last row. No group-count sizing or internal scroll cap.
  // Other Timeline consumers retain their established sizing behavior.
  const timelineMinHeight=compactHierarchy?180:naturalSourceHeight?null:heightVariant==='double'
    ?Math.max(186,110+compactGroupCount*58)
    :Math.max(180,96+compactGroupCount*46);
  const timelineMaxHeight=compactHierarchy?560:naturalSourceHeight?null:heightVariant==='double'
    ?Math.max(timelineMinHeight+28,148+compactGroupCount*72)
    :Math.max(360,Math.min(760,180+compactGroupCount*92));
  const timelineHeightOptions=naturalSourceHeight
    ?{}
    :{minHeight:timelineMinHeight+'px',maxHeight:timelineMaxHeight+'px'};

  useEffect(()=>{setRecoveryWindow(null)},[windowStart,windowEnd]);
  useEffect(()=>{onSelectRef.current=onSelect},[onSelect]);
  useEffect(()=>{onFirstPaintRef.current=onFirstPaint},[onFirstPaint]);
  // Render the authorized Era/Period/Date recovery river immediately while
  // vis-timeline warms up. The editor may begin after either surface paints:
  // waiting only for the vis-ready callback can deadlock a successful read.
  useEffect(()=>{
    if(!onFirstPaintRef.current)return;
    let cancelled=false,first=0,second=0;
    first=window.requestAnimationFrame(()=>{
      second=window.requestAnimationFrame(()=>{
        if(cancelled)return;
        const recovery=containerRef.current?.parentElement?.parentElement
          ?.querySelector('.scope-time-recovery-river');
        if(mode==='trace'&&recovery?.getBoundingClientRect().height>2){
          onFirstPaintRef.current?.();return;
        }
        if(ready&&timelinePainted(containerRef.current))
          onFirstPaintRef.current?.();
      });
    });
    return ()=>{cancelled=true;window.cancelAnimationFrame(first);window.cancelAnimationFrame(second)};
  },[ready,chartError,mode,tracePainted,extraGroups]);
  useEffect(()=>{onGroupToggleRef.current=onGroupToggle},[onGroupToggle]);
  useEffect(()=>{onGroupSelectRef.current=onGroupSelect},[onGroupSelect]);
  useEffect(()=>{onTimeClickRef.current=onTimeClick},[onTimeClick]);
  useEffect(()=>{onBoundaryNavigateRef.current=onBoundaryNavigate},[onBoundaryNavigate]);
  useEffect(()=>{onEraNavigateRef.current=onEraNavigate},[onEraNavigate]);
  useEffect(()=>{onAddRef.current=onAdd},[onAdd]);
  useEffect(()=>{onMoveRef.current=onMove},[onMove]);
  useEffect(()=>{onUpdateRef.current=onUpdate},[onUpdate]);
  useEffect(()=>{onRemoveRef.current=onRemove},[onRemove]);

  useEffect(()=>{
    let cancelled=false;
    let instance=null;
    let initialPanWindow=null;
    let boundaryChangeSent=false;
    timelineRef.current=null;
    setChartError(false);
    if(!containerRef.current||(!rows.length&&!editable&&!extraGroups.length)){setReady(false);return()=>{cancelled=true};}
    setReady(false);
    try{
      if(cancelled||!containerRef.current)return()=>{cancelled=true};
      timelineRowsByIdRef.current=new Map(rows.map(row=>[String(row.id),row]));
      const dataRows=paintRows.map(row=>{
        // vis-timeline turns item.title into the browser's plain title popup.
        // Keep the detail in React and show it in our themed hover card instead.
        const {title,...displayRow}=row;
        return editable?{
          ...displayRow,
          editable:{
          updateTime:row.entryType==='lucus',
          updateGroup:false,
          remove:Boolean(row.recordId)
          }
        }:displayRow;
      });
      const data=new DataSet(dataRows);
      appliedHiddenDatesRef.current=hiddenDates;
      const groupRows=makeTimelineGroups(rows,extraGroups,hasTimeKinds,editable,labels,onGroupToggleRef,onGroupSelectRef);
      const groups=groupRows.length?new DataSet(groupRows):null;
      timelineDataRef.current=data;
      timelineGroupsRef.current=groups;
      const rowById=id=>{
        const stored=data.get(String(id));
        if(!stored)return null;
        const full=timelineRowsByIdRef.current.get(String(id));
        return full?{...full,...stored}:stored;
      };
      // Supply the selected camera range at construction time. Otherwise the
      // timeline may auto-fit all periods during its first layout after an
      // immediate setWindow(), making a chosen period appear to snap back.
      const hasSelectedWindow=Boolean(windowStart&&windowEnd&&
        Number.isFinite(Date.parse(windowStart))&&
        Number.isFinite(Date.parse(windowEnd))&&
        Date.parse(windowEnd)>=Date.parse(windowStart));
      const windowKey=[windowStart,windowEnd,fixedMin,fixedMax].join('|');
      // Keyword drill-down re-creates the visible groups, but it must not
      // reset the shared camera or disorient the source river above it.
      const priorWindow=heightVariant==='double'&&doubleRiverWindowRef.current?.key===windowKey
        ?doubleRiverWindowRef.current.range:null;
      instance=new Timeline(containerRef.current,data,groups,{
        ...(defaultTimeUnit==='auto'?{}:{timeAxis:{scale:defaultTimeUnit,step:1}}),
        ...(hasSelectedWindow?{start:priorWindow?.start||windowStart,end:priorWindow?.end||windowEnd}:{}),
        autoResize:true,
        ...timelineHeightOptions,
        // Explicitly retain a labeled date axis at the bottom of the
        // public density chart; its lane height must leave room for it.
        ...(naturalSourceHeight?{orientation:{axis:'bottom'},showMinorLabels:true,showMajorLabels:true}:{}),
        verticalScroll:!naturalSourceHeight,
        groupOrder:'order',
        locale:timelineLocale,
        locales:{
          [timelineLocale]:{
            current:labels.current,
            time:labels.time,
            deleteSelected:labels.deleteSelected
          }
        },
        format:{
          minorLabels:{
            millisecond:'SSS',second:locale==='en'?'s':'s'+labels.secondUnit,minute:'HH:mm',hour:'HH:mm',weekday:'M/D',day:'M/D',week:'M/D',month:'M/D'+labels.monthUnit,year:'YYYY'
          },
          majorLabels:{
            millisecond:'YYYY/M/D HH:mm:ss',second:'YYYY/M/D HH:mm',minute:'YYYY/M/D',hour:'YYYY/M/D',weekday:'YYYY/M',day:'YYYY/M',week:'YYYY/M',month:'YYYY'+labels.yearUnit,year:''
          }
        },
        // Wheel/pinch zoom and dragging must not require Ctrl, Alt, or other keys.
        horizontalScroll:false,
        zoomable:!readOnlyViewport,
        zoomKey:'',
        zoomMin:1000*60*60*24*14,
        zoomMax:1000*60*60*24*365*50,
        ...(Array.isArray(hiddenDates)&&hiddenDates.length?{hiddenDates}:{}),
        ...(fixedMin&&Number.isFinite(Date.parse(fixedMin))?{min:fixedMin}:{}),
        ...(fixedMax&&Number.isFinite(Date.parse(fixedMax))?{max:fixedMax}:{}),
        selectable:true,
        moveable:!readOnlyViewport,
        editable:editable?{add:Boolean(onAddRef.current),updateTime:true,updateGroup:false,remove:true,overrideItems:false}:false,
        ...(editable?{
          ...(onAddRef.current?{onAdd:(item,callback)=>settle(onAddRef.current,item,null,callback,null)}:{}),
          onMove:(item,callback)=>settle(onMoveRef.current,item,rowById(item.id),callback,null),
          onUpdate:(item,callback)=>settle(onUpdateRef.current,item,rowById(item.id),callback,null),
          onRemove:(item,callback)=>settle(onRemoveRef.current,item,rowById(item.id),callback,null)
        }:{}),
        showCurrentTime:false,
        // Time management is an Era LIST, not an independently stacked item
        // list. Multiple disjoint intervals retain their real dates but share
        // one lane; only an explicitly expanded Period adds another lane.
        stack:compactHierarchy?false:(stackItems||mode!=='source'),
        margin:compactHierarchy
          ?{axis:8,item:{horizontal:2,vertical:3}}
          :mode==='source'?{axis:10,item:{horizontal:3,vertical:5}}
            :{item:{horizontal:8,vertical:12}}
      });
      timelineRef.current=instance;
      instance.on('select',({items:selectedItems=[]})=>{
        const row=rowById(selectedItems[0]);
        if(row?.type==='background')return;
        setSelectedRowId(row?.id||'');
        onSelectRef.current?.(row);
      });
      instance.on('itemover',properties=>{
        const id=String(properties?.item||'');
        const pointer=properties?.event;
        if(!id||!pointer||!Number.isFinite(pointer.clientX)||!Number.isFinite(pointer.clientY))return;
        if(!timelineRowsByIdRef.current.has(id))return;
        setHoverInfo({id,x:pointer.clientX,y:pointer.clientY});
      });
      instance.on('itemout',()=>setHoverInfo(null));
      instance.on('rangechanged',properties=>{
        // Only a real user pan can advance the selected period. A click or a
        // ctrl+wheel zoom must not change periods.
        if(!onBoundaryNavigateRef.current||fixedMin||fixedMax||properties?.byUser!==true||!initialPanWindow||boundaryChangeSent)return;
        const startMs=Date.parse(boundaryStart||windowStart||'');
        const endMs=Date.parse(boundaryEnd||windowEnd||'');
        const visibleStart=properties?.start instanceof Date?properties.start.getTime():Date.parse(properties?.start||'');
        const visibleEnd=properties?.end instanceof Date?properties.end.getTime():Date.parse(properties?.end||'');
        const initialStart=initialPanWindow.start.getTime();
        const initialEnd=initialPanWindow.end.getTime();
        const initialSpan=initialEnd-initialStart;
        const visibleSpan=visibleEnd-visibleStart;
        if(!Number.isFinite(startMs)||!Number.isFinite(endMs)||!Number.isFinite(visibleStart)||!Number.isFinite(visibleEnd)||initialSpan<=0||endMs<=startMs)return;
        if(Math.abs(visibleSpan-initialSpan)>Math.max(86400000,initialSpan*0.03))return;
        const shift=(visibleStart+visibleEnd-initialStart-initialEnd)/2;
        const threshold=Math.max(86400000,initialSpan*0.04);
        if(shift< -threshold&&visibleStart<startMs-threshold){
          boundaryChangeSent=true;
          onBoundaryNavigateRef.current('previous');
        }else if(shift>threshold&&visibleEnd>endMs+threshold){
          boundaryChangeSent=true;
          onBoundaryNavigateRef.current('next');
        }
      });
      // vis-timeline handles mouse double-click and touch double-tap here.
      // A single tap only selects; only an authorized caller may create an lucus.
      instance.on('doubleClick',properties=>{
        if(!onTimeClickRef.current)return;
        if(properties?.what!=='background'&&properties?.what!=='axis')return;
        const time=properties.time instanceof Date?properties.time:new Date(properties.time||'');
        if(Number.isNaN(time.getTime()))return;
        const year=time.getFullYear();
        const month=String(time.getMonth()+1).padStart(2,'0');
        const day=String(time.getDate()).padStart(2,'0');
        onTimeClickRef.current(year+'-'+month+'-'+day);
      });
      if(hasSelectedWindow){
        instance.setWindow(priorWindow?.start||windowStart,priorWindow?.end||windowEnd,{animation:false});
      }else{
        instance.fit({animation:false});
      }
      initialPanWindow=instance.getWindow();
      setReady(true);
    }catch(error){
      console.error('Culture timeline initial rendering failed',error);
      if(!cancelled){setReady(false);setChartError(true);}
    }
    return()=>{
      cancelled=true;
      if(instance&&heightVariant==='double'){
        try{
          doubleRiverWindowRef.current={
            key:[windowStart,windowEnd,fixedMin,fixedMax].join('|'),
            range:instance.getWindow()
          };
        }catch{doubleRiverWindowRef.current=null;}
      }
      const ownedData=timelineDataRef.current;
      const ownedGroups=timelineGroupsRef.current;
      if(timelineRef.current===instance){
        timelineRef.current=null;
        timelineDataRef.current=null;
        timelineGroupsRef.current=null;
        setHoverInfo(null);
      }
      if(instance){
        try{instance.destroy();}catch{/* The timeline may already be detached. */}
      }
      // DataSet retains every row and callback until cleared. Release both
      // snapshots and the ID index on route changes or timeline replacement.
      try{ownedData?.clear();}catch{/* DataSet may already be destroyed. */}
      try{ownedGroups?.clear();}catch{/* Empty timelines have no group set. */}
      timelineRowsByIdRef.current.clear();
    };
  },[preserveTimelineInstance?null:paintRows,preserveTimelineInstance?null:extraGroups,
    hasTimeKinds,preserveTimelineInstance?null:timelineMinHeight,
    preserveTimelineInstance?null:timelineMaxHeight,
    Boolean(rows.length||editable||extraGroups.length),
    heightVariant,mode,naturalSourceHeight,stackItems,readOnlyViewport,
    heightVariant==='double'?null:windowStart,heightVariant==='double'?null:windowEnd,
    boundaryStart,boundaryEnd,fixedMin,fixedMax,
    preserveTimelineInstance?null:hiddenDates,editable,locale,labels,timelineLocale,defaultTimeUnit]);

  // The merged Era + source river keeps one vis-timeline instance while
  // its selected Era changes. Move the shared camera in place instead of
  // tearing down the canvas and reconnecting both river layers.
  useEffect(()=>{
    if(heightVariant!=='double'||!ready||!windowStart||!windowEnd)return;
    const timeline=timelineRef.current;
    if(!timeline)return;
    const start=Date.parse(windowStart),end=Date.parse(windowEnd);
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return;
    try{
      const current=timeline.getWindow();
      if(current?.start instanceof Date&&current?.end instanceof Date&&
        current.start.getTime()===start&&current.end.getTime()===end)return;
      timeline.setWindow(windowStart,windowEnd,{animation:cameraAnimation});
    }catch(error){
      console.error('Culture Era viewport update failed',error);
    }
  },[heightVariant,ready,windowStart,windowEnd,cameraAnimation]);

  // When a group opens, mutate existing datasets instead of destroying and
  // recreating vis-timeline. Preserve camera zoom, pan and touch scroll.
  useEffect(()=>{
    if(!preserveTimelineInstance||!ready)return;
    const timeline=timelineRef.current,data=timelineDataRef.current;
    if(!timeline||!data)return;
    timelineRowsByIdRef.current=new Map(rows.map(row=>[String(row.id),row]));
    const nextRows=paintRows.map(row=>{
      const {title,...displayRow}=row;
      return editable?{
        ...displayRow,editable:{updateTime:row.entryType==='lucus',updateGroup:false,remove:Boolean(row.recordId)}
      }:displayRow;
    });
    const nextGroups=makeTimelineGroups(rows,extraGroups,hasTimeKinds,editable,labels,onGroupToggleRef,onGroupSelectRef);
    const groups=timelineGroupsRef.current;
    try{
      if(groups){
        const existingGroupIds=new Set(groups.getIds());
        const wantedGroups=new Set(nextGroups.map(group=>group.id));
        const changedGroups=nextGroups.filter(group=>{
          const old=groups.get(group.id);
          return !old||old.title!==group.title||old.order!==group.order
            ||old.className!==group.className
            ||String(old.content?.textContent??old.content)!==String(group.content?.textContent??group.content);
        });
        if(changedGroups.length)groups.update(changedGroups);
        const previousRowIds=new Set(data.getIds());
        const incoming=new Set(nextRows.map(row=>row.id));
        const obsoleteRows=[...previousRowIds].filter(id=>!incoming.has(id));
        if(obsoleteRows.length)data.remove(obsoleteRows);
        const changedRows=nextRows.filter(row=>{
          const old=data.get(row.id);
          return !old||old.group!==row.group||old.start!==row.start||old.end!==row.end
            ||old.content!==row.content
            ||old.className!==row.className||old.style!==row.style
            ||old.workCount!==row.workCount;
        });
        if(changedRows.length)data.update(changedRows);
        const obsoleteGroups=[...existingGroupIds].filter(id=>!wantedGroups.has(id));
        if(obsoleteGroups.length)groups.remove(obsoleteGroups);
        // A published root can arrive before child rows. DataSet updates alone
        // do not reliably recompute vis-timeline's row geometry after an
        // asynchronous root/child transition. Redraw the existing instance
        // once, preserving its camera and avoiding chart re-creation.
        if(changedGroups.length||changedRows.length||obsoleteRows.length||obsoleteGroups.length){
          timeline.redraw();
        }
      }else if(nextGroups.length){
        const newGroups=new DataSet(nextGroups);
        timeline.setGroups(newGroups);
        timelineGroupsRef.current=newGroups;
        const previousRowIds=new Set(data.getIds());
        data.remove([...previousRowIds].filter(id=>!nextRows.some(row=>row.id===id)));
        data.update(nextRows);
        timeline.redraw();
      }
      // The public river's geometry is owned by vis-timeline itself.
      // Existing dataset mutations above already trigger redraw as needed.
      if(!naturalSourceHeight)
        timeline.setOptions({minHeight:timelineMinHeight+'px',maxHeight:timelineMaxHeight+'px'});
    }catch(error){
      console.error('Culture river in-place group update failed',error);
      setChartError(true);
    }
  },[rows,paintRows,extraGroups,hasTimeKinds,editable,heightVariant,naturalSourceHeight,preserveTimelineInstance,ready,timelineMinHeight,timelineMaxHeight,labels]);

  // The root total bars arrive after the initial chart has mounted.
  // Repaint the existing chart on the first animation frame after its data update.
  useEffect(()=>{
    if(heightVariant!=='double'||!ready||!rows.some(row=>row.entryType==='source_total'))return;
    let cancelled=false;
    const frame=window.requestAnimationFrame(()=>{
      if(!cancelled&&timelineRef.current)timelineRef.current.redraw();
    });
    return ()=>{cancelled=true;window.cancelAnimationFrame(frame);};
  },[heightVariant,ready,rows]);

  // vis-timeline can accept a DataSet update while its virtualized range
  // items are not yet painted. Detect a genuinely blank numeric river using
  // already-loaded rows and expose the existing accessible list fallback.
  // No additional API/database request is made by this visual health check.
  useEffect(()=>{
    if(heightVariant!=='double'||!ready||!rows.some(row=>row.entryType==='source_total'))return;
    let cancelled=false;
    let frame=0;
    const painted=()=>Array.from(containerRef.current?.querySelectorAll('.vis-item.scope-period-density.vis-range')||[])
      .some(element=>element.getBoundingClientRect().width>0&&element.getBoundingClientRect().height>0);
    const timer=window.setTimeout(()=>{
      if(cancelled||!timelineRef.current||painted())return;
      // One recovery redraw if a ready timeline has source rows but no bars.
      timelineRef.current.redraw();
      frame=window.requestAnimationFrame(()=>{
        if(!cancelled&&!painted())setChartError(true);
      });
    },350);
    return()=>{cancelled=true;window.clearTimeout(timer);if(frame)window.cancelAnimationFrame(frame);};
  },[heightVariant,ready,rows]);


  // The parallel recovery hierarchy is already visible when a transaction
  // resolves, even if vis-timeline has not yet painted its DOM. Retire it
  // only after measuring the actual vis labels/bars inside their panels.
  useEffect(()=>{
    if(mode!=='trace'||!ready||!extraGroups.length||chartError)return;
    let cancelled=false,frame=0;
    frame=window.requestAnimationFrame(()=>{
      if(!cancelled&&timelinePainted(containerRef.current))setTracePainted(true);
    });
    const timer=window.setTimeout(()=>{
      if(cancelled)return;
      if(timelinePainted(containerRef.current)){setTracePainted(true);return;}
      try{timelineRef.current?.redraw()}catch{}
      frame=window.requestAnimationFrame(()=>{
        if(cancelled)return;
        if(timelinePainted(containerRef.current))setTracePainted(true);
        else setChartError(true);
      });
    },400);
    return()=>{
      cancelled=true;
      window.clearTimeout(timer);
      if(frame)window.cancelAnimationFrame(frame);
    };
  },[mode,ready,rows,extraGroups,chartError]);

  // Density analysis is lazy-loaded after first paint. Updating the source
  // river's hidden date ranges must not destroy/recreate the entire chart.
  useEffect(()=>{
    if(heightVariant!=='double'||!ready||appliedHiddenDatesRef.current===hiddenDates)return;
    const timeline=timelineRef.current;
    if(!timeline)return;
    try{
      timeline.setOptions({hiddenDates:Array.isArray(hiddenDates)?hiddenDates:[]});
      appliedHiddenDatesRef.current=hiddenDates;
    }catch(error){
      console.error('Culture river hidden-date update failed',error);
      setChartError(true);
    }
  },[heightVariant,ready,hiddenDates]);

  // One noninteractive time marker extends across every visible group.
  useEffect(()=>{
    const timeline=timelineRef.current;
    if(!ready||!timeline||!lucusInsight?.date)return;
    const markerId='culture-candidate-focus';
    try{timeline.addCustomTime(new Date(lucusInsight.date+'T12:00:00'),markerId);}
    catch{return;}
    return()=>{try{timeline.removeCustomTime(markerId);}catch{/* Already destroyed. */}};
  },[ready,lucusInsight?.date]);

  // Explicit alternatives to gestures, available on touch, mouse, and keyboard.
  function changeWindow(action){
    if(chartError&&mode==='trace'){
      if(action==='reset'){setRecoveryWindow(null);return;}
      setRecoveryWindow(current=>{
        const from=Date.parse(current?.start||windowStart),until=Date.parse(current?.end||windowEnd);
        if(!Number.isFinite(from)||!Number.isFinite(until)||until<=from)return current;
        const width=until-from,mid=(from+until)/2;
        if(action==='zoom-in')return {start:new Date(mid-width*.325).toISOString().slice(0,10),end:new Date(mid+width*.325).toISOString().slice(0,10)};
        if(action==='zoom-out')return {start:new Date(mid-width*.77).toISOString().slice(0,10),end:new Date(mid+width*.77).toISOString().slice(0,10)};
        const move=width*.35*(action==='earlier'?-1:1);
        return {start:new Date(from+move).toISOString().slice(0,10),end:new Date(until+move).toISOString().slice(0,10)};
      });
      return;
    }
    const timeline=timelineRef.current;
    if(!timeline)return;
    if(action==='zoom-in')return timeline.zoomIn(.35,{animation:cameraAnimation});
    if(action==='zoom-out')return timeline.zoomOut(.35,{animation:cameraAnimation});
    if(action==='reset'){
      if(windowStart&&windowEnd&&Number.isFinite(Date.parse(windowStart))&&Number.isFinite(Date.parse(windowEnd))){
        return timeline.setWindow(windowStart,windowEnd,{animation:cameraAnimation});
      }
      return timeline.fit({animation:cameraAnimation});
    }
    const {start,end}=timeline.getWindow();
    const from=start.getTime(),to=end.getTime();
    if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)return;
    const shift=(to-from)*.35*(action==='later'?1:-1);
    timeline.setWindow(new Date(from+shift),new Date(to+shift),{animation:cameraAnimation});
  }
  function selectFromList(event){
    const row=rows.find(item=>item.id===event.target.value)||null;
    setSelectedRowId(row?.id||'');
    if(row)timelineRef.current?.setSelection([row.id],{focus:true,animation:cameraAnimation});
    onSelectRef.current?.(row);
  }

  if(!rows.length&&!editable&&!extraGroups.length&&!onEraNavigate)return <div className='scope-period-timeline-wrap scope-period-timeline-empty'><div className='scope-period-timeline scope-period-timeline-empty-line' role='region' aria-label={t('時間長河')}/><p><FieldText text={mode==='overview'?'尚未設定時期，目前以「所有」總覽顯示。':'目前時期尚無可顯示的時間資料。'}/></p></div>;

  const showTraceRecovery=mode==='trace'&&extraGroups.length>0&&(chartError||!tracePainted);
  return <div className='scope-period-timeline-wrap'>
    {!readOnlyViewport?<div className='scope-timeline-controls' role='group' aria-label={t('時間長河操作')}>
      <button type='button' className='loc-button'
        aria-label={onEraNavigate?'往較早時代移動':t('往較早時間移動')}
        disabled={onEraNavigate?Boolean(eraNavigationDisabled?.previous):!ready&&!(chartError&&mode==='trace')}
        onClick={()=>onEraNavigateRef.current
          ?onEraNavigateRef.current('previous'):changeWindow('earlier')}>←</button>
      <button type='button' className='loc-button'
        aria-label={onEraNavigate?'往較新時代移動':t('往較晚時間移動')}
        disabled={onEraNavigate?Boolean(eraNavigationDisabled?.next):!ready&&!(chartError&&mode==='trace')}
        onClick={()=>onEraNavigateRef.current
          ?onEraNavigateRef.current('next'):changeWindow('later')}>→</button>
      <button type='button' className='loc-button' aria-label={t('放大時間長河')} disabled={!ready&&!(chartError&&mode==='trace')} onClick={()=>changeWindow('zoom-in')}>＋</button>
      <button type='button' className='loc-button' aria-label={t('縮小時間長河')} disabled={!ready&&!(chartError&&mode==='trace')} onClick={()=>changeWindow('zoom-out')}>－</button>
      <button type='button' className='loc-button' aria-label={t('重置時間長河視野')} disabled={!ready&&!(chartError&&mode==='trace')} onClick={()=>changeWindow('reset')}><FieldText text="重置"/></button>
      {onSelect&&!editable?<div className='scope-timeline-focus-slot' aria-live='polite'>
        <AnimatePresence initial={false} mode='wait'>
          {selectedRow?<motion.output key={selectedRow.id}
            className='scope-timeline-focus-pill'
            initial={reduceMotion?false:{opacity:0,x:8}}
            animate={{opacity:1,x:0}} exit={reduceMotion?{opacity:0}:{opacity:0,x:-8}}
            transition={{duration:reduceMotion?0:.2,ease:'easeOut'}}>
            <time dateTime={String(selectedRow.start).slice(0,10)}>{dateLabel(selectedRow.start)}</time>
            <span>{typeof selectedRow.content==='string'?selectedRow.content:String(selectedRow.title||selectedRow.period||'時間紀錄')}</span>
          </motion.output>:null}
        </AnimatePresence>
      </div>:null}
    </div>:null}
    {onSelect&&mode==='overview'&&rows.length<=250?<label className='scope-timeline-item-picker'>
      <span><FieldText text="選擇河道紀錄"/></span>
      <select className='scope-select' aria-label={t('選擇河道紀錄')} value={rows.some(row=>row.id===selectedRowId)?selectedRowId:''} onChange={selectFromList}>
        <option value=''><FieldText text="請選擇日期或紀錄"/></option>
        {rows.map(row=><option key={row.id} value={row.id}>{String(row.start||'').slice(0,10)} · {row.content||row.title||row.entryType||labels.record}</option>)}
      </select>
    </label>:null}
    {chartError&&mode!=='trace'?<p className='scope-status' role='alert'><FieldText text="河道已有統計資料，但圖表沒有正常繪製；以下保留日期與筆數清單。"/></p>:null}
    {!ready&&!chartError&&!showTraceRecovery?<div className='scope-culture-density-loading' role='status' aria-live='polite' aria-busy='true'>
      <span className='scope-culture-density-loading__bar' aria-hidden='true'/>
      <span>正在繪製時間長河…</span>
    </div>:null}
    <div className={showTraceRecovery?'scope-trace-progressive-shell':undefined}>
      <div className='scope-river-reveal-shell' style={chartError&&mode==='trace'?{display:'none'}:undefined}>
        <div ref={containerRef} onPointerLeave={()=>setHoverInfo(null)} data-lucus-gesture={onTimeClick?'double-tap':'none'} className='scope-period-timeline' role='region' aria-label={t(mode==='overview'?'所有時期與定錨點時間長河':'時間長河')} style={naturalSourceHeight?undefined:{'--scope-period-timeline-min-height':timelineMinHeight+'px'}}/>
        {/* The existing vis-timeline still owns gestures/camera once painted. */}
        {unfoldCurtain&&ready&&!reduceMotion?<motion.div className='scope-river-unfold-curtain'
          aria-hidden='true' initial={{scaleX:1}} animate={{scaleX:0}}
          transition={{duration:.55,ease:[.22,.8,.2,1]}}/>:null}
      </div>
      {showTraceRecovery?<TimeLucusRecovery rows={rows} groups={extraGroups}
        eraColors={eraVisuals.colors} eraBackgrounds={eraVisuals.backgrounds}
        windowStart={recoveryWindow?.start||windowStart}
        windowEnd={recoveryWindow?.end||windowEnd}
        onToggle={groupId=>onGroupToggleRef.current?.(groupId)}
        onSelect={row=>{setSelectedRowId(row.id);onSelectRef.current?.(row)}}/>:null}
    </div>
    {hoveredRow&&hoverCardPosition&&typeof document!=='undefined'?createPortal(
      <AnimatePresence initial={false}>
        <motion.aside key={hoveredRow.id} className='scope-river-hover-card' role='tooltip'
          style={hoverCardPosition}
          initial={reduceMotion?false:{opacity:0,y:5,scale:.985}}
          animate={{opacity:1,y:0,scale:1}}
          exit={reduceMotion?{opacity:0}:{opacity:0,y:3,scale:.99}}
          transition={reduceMotion?{duration:0}:{duration:.16,ease:'easeOut'}}>
          <span className='scope-river-hover-card__date'>
            {dateLabel(hoveredRow.start)}{hoveredRow.end?' ～ '+dateLabel(hoveredRow.end):''}
          </span>
          <strong>{String(hoveredRow.content||hoveredRow.raw?.title||hoveredRow.raw?.name||hoveredRow.period||labels.record)}</strong>
          {hoveredRow.title?<p>{hoveredRow.title}</p>:null}
          {hoveredRow.workCount>0?<span className='scope-river-hover-card__count'>{hoveredRow.workCount.toLocaleString(locale)} 筆關聯</span>:null}
        </motion.aside>
      </AnimatePresence>,document.body
    ):null}
    <AnimatePresence initial={false}>
      {lucusInsight?<motion.aside key={lucusInsight.date}
        className='scope-candidate-insight' role='status' aria-live='polite'
        initial={reduceMotion?false:{opacity:0,y:8}}
        animate={{opacity:1,y:0}} exit={reduceMotion?{opacity:0}:{opacity:0,y:-6}}
        transition={{duration:reduceMotion?0:.23,ease:'easeOut'}}>
        <button className='scope-candidate-insight-close' type='button' onClick={onLucusClose} aria-label={lucusLabels?.close||'Close'}>×</button>
        <strong>{lucusLabels?.date||'Date'}：{lucusInsight.date}</strong>
        <div>{lucusLabels?.before||'Before'}：{lucusInsight.before.toLocaleString(locale)} · {lucusLabels?.after||'After'}：{lucusInsight.after.toLocaleString(locale)}</div>
        {lucusInsight.reason?<p>{lucusLabels?.reason||'Reason'}：{lucusInsight.reason}</p>:null}
      </motion.aside>:null}
    </AnimatePresence>
    {chartError&&mode!=='trace'?<ol className='scope-list'>
      {fallbackRows.map(row=><li key={row.id}><strong>{row.content}</strong>{row.group?<span> · {groupLabel(row.group)}</span>:null}<span> · {dateLabel(row.start)}</span>{row.title?<p>{row.title}</p>:null}</li>)}
    </ol>:null}
  </div>;
}
