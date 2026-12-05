'use client';

import {useEffect,useMemo,useRef,useState} from 'react';
import {useUiText} from '../../i18n/UiText';
import {useUiSection} from '../../i18n/ui-locale';
import {searchGalaxyRows,selectGalaxyIdentity} from '../galaxy/galaxy-query';
import {selectLocSearchScopes} from '../scope/scope-data';
import {compileKeywordLiteralMatcher} from '../keywords/literal-matcher.mjs';
import {keywordScanText} from '../keywords/content-filter.mjs';
import {galaxyInterNetEdges} from '../../../packages/zenstack/galaxy-inter-net.mjs';
import {searchRelationGroups,relationGraph} from '../../modular/search-relation-model.mjs';
import {PUBLISHED_SEARCH_PATTERNS} from '../../modular/published-search-patterns.js';
import {featureNavigationHref} from '../../modular/routing/feature-navigation';
import GalaxyLucusInterNet from '../../modular/GalaxyLucusInterNet';
import {knowledgeGlobePositions} from './knowledge-globe-graph.mjs';
import styles from './KnowledgeGlobeTest.module.css';

const RESULT_LIMIT=48;
const norm=value=>String(value??'').normalize('NFKC').trim().toLocaleLowerCase('zh-Hant');
const RELATION_LABELS=Object.freeze({
  source_id:'上筆文章',
  ref_id:'參考資料',
  target_id:'關聯文章'
});
const isUid=value=>/^[A-Za-z0-9]{8}$/.test(String(value||''));

function articleResult(entry){
  const row=entry?.row||{};
  const uid=String(row.uid||'').trim();
  const scopeId=String(row.scope_id||'').trim();
  if(!uid||!scopeId)return null;
  return {
    key:scopeId+':'+uid,
    uid,
    scopeId,
    title:String(row.title||'未命名文章').trim()||'未命名文章',
    source:String(row.site||entry?.source||scopeId).trim(),
    date:String(row.date||row.createtime||'').slice(0,10)
  };
}

function listRows(items=[],label=''){
  return items.map((item,index)=>({
    key:String(item?.uid||item?.date||item?.title||label)+':'+index,
    uid:String(item?.uid||''),
    title:String(item?.title||item?.location||item?.date||'').trim(),
    date:String(item?.date||'').slice(0,10)
  })).filter(item=>item.title);
}

function GraphView({graph,groups,mode,onModeChange,onNodeAction,t,rotation,setRotation}){
  const dragRef=useRef(null);
  const positions=useMemo(()=>knowledgeGlobePositions(graph,{
    mode,yaw:rotation.yaw,pitch:rotation.pitch
  }),[graph,mode,rotation]);
  const nodeById=useMemo(()=>new Map(graph.nodes.map(node=>[node.id,node])),[graph]);
  const edgeColor=edge=>edge.colorKey||'var(--loc-knowledge-accent,#58c8d8)';
  const startRotate=event=>{
    if(mode!=='3d'||event.button!==0)return;
    dragRef.current={x:event.clientX,y:event.clientY};
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const rotate=event=>{
    if(!dragRef.current)return;
    const dx=event.clientX-dragRef.current.x;
    const dy=event.clientY-dragRef.current.y;
    dragRef.current={x:event.clientX,y:event.clientY};
    setRotation(previous=>({
      yaw:previous.yaw+dx*.006,
      pitch:Math.max(-1.15,Math.min(1.15,previous.pitch+dy*.006))
    }));
  };
  const stopRotate=()=>{dragRef.current=null;};
  const activate=node=>{
    if(!node)return;
    if(node.kind==='root'){onNodeAction({kind:'root'});return;}
    if(node.kind==='branch'){onNodeAction({kind:'branch',id:node.id.slice(7)});return;}
    const groupId=node.id.slice(0,node.id.indexOf(':'));
    const group=groups.find(item=>item.id===groupId);
    const item=group?.items.find(entry=>entry.id===node.id);
    if(item)onNodeAction({kind:'item',item});
  };
  const handleKey=(event,node)=>{
    if(event.key!=='Enter'&&event.key!==' ')return;
    event.preventDefault();
    event.stopPropagation();
    activate(node);
  };
  const orderedNodes=[...graph.nodes].sort((a,b)=>
    (positions.get(a.id)?.depth||0)-(positions.get(b.id)?.depth||0));
  return <section className={styles.graphPanel} aria-label={t('graphLabel')}>
    <div className={styles.graphToolbar}>
      <div className={styles.viewSwitch} role="group" aria-label={t('viewMode')}>
        <button type="button" aria-pressed={mode==='2d'}
          className={mode==='2d'?styles.activeView:''}
          onClick={()=>onModeChange('2d')}>{t('view2d')}</button>
        <button type="button" aria-pressed={mode==='3d'}
          className={mode==='3d'?styles.activeView:''}
          onClick={()=>onModeChange('3d')}>{t('view3d')}</button>
      </div>
      {mode==='3d'?<>
        <span className={styles.rotateHint}>{t('rotateHint')}</span>
        <button type="button" className={styles.resetView}
          onClick={()=>setRotation({yaw:-.35,pitch:.12})}>{t('resetView')}</button>
      </>:null}
    </div>
    <div className={styles.graphStage}>
      <svg className={styles.graphSvg} viewBox="0 0 1100 680"
        role="group" aria-label={t('graphLabel')}
        onPointerDown={startRotate} onPointerMove={rotate}
        onPointerUp={stopRotate} onPointerCancel={stopRotate}
        onLostPointerCapture={stopRotate}>
        {mode==='3d'?<g className={styles.globeGuides} aria-hidden="true">
          <circle cx="550" cy="340" r="286"/>
          <ellipse cx="550" cy="340" rx="286" ry="118"/>
          <ellipse cx="550" cy="340" rx="118" ry="286"/>
          <path d="M264 340H836M550 54V626"/>
        </g>:null}
        <g className={styles.graphEdges} aria-hidden="true">
          {graph.edges.map(edge=>{
            const from=positions.get(edge.from),to=positions.get(edge.to);
            if(!from||!to)return null;
            return <line key={edge.id} x1={from.x} y1={from.y}
              x2={to.x} y2={to.y} stroke={edgeColor(edge)}
              opacity={mode==='3d'?Math.min(from.opacity,to.opacity)*.78:.62}/>;
          })}
        </g>
        <g className={styles.graphNodes}>
          {orderedNodes.map(node=>{
            const point=positions.get(node.id);
            if(!point)return null;
            const root=node.kind==='root',branch=node.kind==='branch';
            const radius=(root?23:branch?17:11)*point.scale;
            const fill=root?'var(--loc-knowledge-accent,#58c8d8)':
              node.colorKey||'var(--loc-knowledge-accent,#58c8d8)';
            const label=String(node.label||'');
            return <g key={node.id} className={styles.graphNode}
              role="button" tabIndex={0} aria-label={label}
              transform={'translate('+point.x+' '+point.y+')'}
              opacity={point.opacity}
              onPointerDown={event=>event.stopPropagation()}
              onClick={event=>{event.stopPropagation();activate(node);}}
              onKeyDown={event=>handleKey(event,node)}>
              <circle r={radius+7} className={styles.nodeHalo}/>
              <circle r={radius} fill={fill} className={root?styles.rootNode:''}/>
              <text y={radius+19} textAnchor="middle"
                className={root?styles.rootLabel:styles.nodeLabel}>
                {label.length>25?label.slice(0,24)+'…':label}
              </text>
              <title>{label}</title>
            </g>;
          })}
        </g>
      </svg>
    </div>
    <div className={styles.graphLegend} role="group" aria-label={t('graphBranches')}>
      {groups.map(group=><button type="button" key={group.id}
        aria-pressed={graph.nodes.some(node=>node.id==='branch:'+group.id)&&
          graph.nodes.some(node=>node.kind==='leaf'&&node.id.startsWith(group.id+':'))}
        style={{'--branch-color':group.color}}
        onClick={()=>onNodeAction({kind:'branch',id:group.id})}>
        <span aria-hidden="true"/>{group.label} · {group.items.length}
      </button>)}
    </div>
  </section>;
}

export default function KnowledgeGlobeTest(){
  useUiSection('uiExtra.knowledgeGlobe');
  const t=useUiText();
  const [query,setQuery]=useState('');
  const [results,setResults]=useState([]);
  const [submittedQuery,setSubmittedQuery]=useState('');
  const [status,setStatus]=useState('');
  const [error,setError]=useState('');
  const [searching,setSearching]=useState(false);
  const [scopes,setScopes]=useState([]);
  const [selected,setSelected]=useState(null);
  const [detail,setDetail]=useState(null);
  const [detailStatus,setDetailStatus]=useState('idle');
  const [detailError,setDetailError]=useState('');
  const [expanded,setExpanded]=useState('');
  const [viewMode,setViewMode]=useState('3d');
  const [rotation,setRotation]=useState({yaw:-.35,pitch:.12});
  const scopesPromiseRef=useRef(null);
  const scopesRef=useRef([]);
  const searchRequestRef=useRef(null);
  const detailRequestRef=useRef(null);
  const searchRequestIdRef=useRef(0);
  const detailRequestIdRef=useRef(0);

  useEffect(()=>()=>{ 
    searchRequestIdRef.current++;
    detailRequestIdRef.current++;
    searchRequestRef.current?.abort();
    detailRequestRef.current?.abort();
  },[]);

  const keywordMatcher=useMemo(()=>{
    if(!detail?.scope_id)return null;
    const words=PUBLISHED_SEARCH_PATTERNS[detail.scope_id]||[];
    return words.length?compileKeywordLiteralMatcher(words.map(norm)):null;
  },[detail?.scope_id]);
  const keywordHits=useMemo(()=>{
    if(!detail||detail.keyword===false||!keywordMatcher)return null;
    return keywordMatcher.countMatches(norm(keywordScanText(detail)))
      .sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  },[detail,keywordMatcher]);
  const groups=useMemo(()=>detail
    ?searchRelationGroups(detail,keywordHits?.length??null)
    :[],[detail,keywordHits]);
  const graph=useMemo(()=>detail
    ?relationGraph(groups,expanded,detail.title)
    :{nodes:[],edges:[]},[detail,groups,expanded]);
  const interNet=useMemo(()=>detail?galaxyInterNetEdges(detail,{
    place:detail.trace_place,
    relatedTitles:detail.relation_titles,
    federated:detail.inter_net_federated===true
  }):null,[detail]);
  const timeRows=useMemo(()=>detail?[
    ...listRows(detail.related_time?.eras).map(row=>({...row,kind:'era'})),
    ...listRows(detail.related_time?.periods).map(row=>({...row,kind:'period'})),
    ...listRows(detail.related_time?.lucus).map(row=>({...row,kind:'date'}))
  ]:[],[detail]);
  const spaceRows=useMemo(()=>detail?[
    ...(detail.related_space?.place?[{
      key:'place:'+detail.related_space.place.uid,
      uid:detail.related_space.place.uid,
      title:detail.related_space.place.title||detail.related_space.place.location||t('pointLabel'),
      kind:'point'
    }]:[]),
    ...listRows(detail.related_space?.routes).map(row=>({...row,kind:'path'})),
    ...listRows(detail.related_space?.traces).map(row=>({...row,kind:'trace'}))
  ]:[],[detail,t]);
  const relationRows=useMemo(()=>{
    const edges=interNet?.branches?.relation||[];
    return edges.map((edge,index)=>({
      key:edge.field+':'+edge.value+':'+index,
      uid:edge.value,
      title:edge.label||detail?.relation_titles?.[edge.value]||edge.value,
      label:RELATION_LABELS[edge.field]||t('relationLabel'),
      field:edge.field
    }));
  },[interNet,detail,t]);
  const externalRows=useMemo(()=>(detail?.links||[]).map((link,index)=>({
    key:link.id||link.href+':'+index,
    href:link.href,
    label:link.label==='媒體連結'?t('mediaLink'):t('articleUrl')
  })),[detail,t]);

  useEffect(()=>{
    if(!groups.length){setExpanded('');return;}
    if(!groups.some(group=>group.id===expanded))setExpanded(groups[0].id);
  },[groups,expanded]);

  async function runSearch(event){
    event.preventDefault();
    const term=String(query||'').trim();
    searchRequestRef.current?.abort();
    detailRequestRef.current?.abort();
    const requestId=++searchRequestIdRef.current;
    detailRequestIdRef.current++;
    setSelected(null);
    setDetail(null);
    setDetailStatus('idle');
    setDetailError('');
    setExpanded('');
    setError('');
    setResults([]);
    setSubmittedQuery(term);

    if(!term){
      setStatus(t('empty'));
      setSearching(false);
      searchRequestRef.current=null;
      return;
    }

    const controller=new AbortController();
    searchRequestRef.current=controller;
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(60000)]);
    setStatus(t('searching'));
    setSearching(true);
    try{
      if(!scopesPromiseRef.current){
        scopesPromiseRef.current=selectLocSearchScopes().then(rows=>{
          scopesRef.current=Array.isArray(rows)?rows:[];
          setScopes(scopesRef.current);
          return scopesRef.current;
        });
      }
      let available;
      try{
        available=await scopesPromiseRef.current;
      }catch(scopeError){
        scopesPromiseRef.current=null;
        throw scopeError;
      }
      if(requestId!==searchRequestIdRef.current||signal.aborted)return;
      if(!Array.isArray(available)||!available.length){
        setStatus(t('noScopes'));
        return;
      }
      const response=await searchGalaxyRows(available,term,{
        limit:RESULT_LIMIT,sortDirection:'desc',signal
      });
      if(requestId!==searchRequestIdRef.current||signal.aborted)return;
      const seen=new Set(),items=[];
      for(const entry of response?.rows||[]){
        const item=articleResult(entry);
        if(!item||seen.has(item.key))continue;
        seen.add(item.key);
        items.push(item);
      }
      setResults(items);
      let nextStatus=items.length
        ?t('resultsFound').replace('{count}',String(items.length))
        :t('noResults');
      if(response?.failures?.length)nextStatus+=' '+t('partial');
      if(response?.hasMore)nextStatus+=' '+t('moreResults');
      setStatus(nextStatus);
    }catch(searchError){
      if(requestId!==searchRequestIdRef.current||controller.signal.aborted)return;
      setStatus('');
      setError(signal.aborted?t('timeout'):String(searchError?.message||searchError||t('searchFailed')));
    }finally{
      if(requestId===searchRequestIdRef.current){
        setSearching(false);
        if(searchRequestRef.current===controller)searchRequestRef.current=null;
      }
    }
  }

  async function selectArticle(item){
    if(!item?.uid||!item?.scopeId)return;
    const scope=scopesRef.current.find(entry=>entry.id===item.scopeId);
    if(!scope){
      setDetailError(t('scopeUnavailable'));
      setDetailStatus('error');
      return;
    }
    detailRequestRef.current?.abort();
    const requestId=++detailRequestIdRef.current;
    const controller=new AbortController();
    detailRequestRef.current=controller;
    setSelected(item);
    setDetail(null);
    setDetailStatus('loading');
    setDetailError('');
    setExpanded('');
    try{
      const row=await selectGalaxyIdentity(scope,item.uid,{signal:controller.signal});
      if(requestId!==detailRequestIdRef.current||controller.signal.aborted)return;
      if(!row)throw new Error(t('articleUnavailable'));
      setDetail(row);
      setDetailStatus('ready');
    }catch(readError){
      if(requestId!==detailRequestIdRef.current||controller.signal.aborted)return;
      setDetailStatus('error');
      setDetailError(String(readError?.message||readError||t('detailFailed')));
    }finally{
      if(requestId===detailRequestIdRef.current&&detailRequestRef.current===controller)
        detailRequestRef.current=null;
    }
  }

  function runGraphAction(action){
    if(action.kind==='root'){setExpanded('');return;}
    if(action.kind==='branch'){
      setExpanded(previous=>previous===action.id?'':action.id);
      return;
    }
    const item=action.item;
    const target=item?.action;
    if(!target)return;
    if(target.kind==='galaxy'){
      void selectArticle({
        uid:target.uid,scopeId:detail?.scope_id,
        title:item.label,source:detail?.site||detail?.scope_id
      });
    }else if(target.kind==='feature'){
      window.location.assign(featureNavigationHref(
        detail?.scope_id,target.feature,target.navigation
      ));
    }else if(target.kind==='external'&&/^https?:\/\//i.test(target.href||'')){
      if(window.confirm(t('externalConfirm')+'\n'+target.href))
        window.open(target.href,'_blank','noopener,noreferrer');
    }
  }

  const noArticleContext=!detail&&detailStatus==='idle';
  const sourceEdges=interNet?.branches?.source||[];
  const sourceLabel=String(detail?.site||'').trim();

  return <section className={styles.layout} aria-label={t('title')}>
    <aside className={styles.sidePanel} aria-label={t('leftTitle')}>
      <h2 className={styles.panelTitle}>{t('leftTitle')}</h2>
      {noArticleContext?<p className={styles.sideEmpty}>{t('leftEmpty')}</p>:null}
      {detailStatus==='loading'?<p className={styles.sideEmpty} role="status">{t('detailLoading')}</p>:null}
      {detailStatus==='error'?<p className={styles.sideEmpty} role="alert">{detailError}</p>:null}
      {detail?<div className={styles.sideSections}>
        <section className={styles.sideSection}>
          <h3>{t('timeLucus')}</h3>
          {detail.article_day?<p className={styles.contextDate}>{t('dateLabel')} · {detail.article_day}</p>:null}
          {timeRows.length?<ul className={styles.sideList}>
            {timeRows.map(row=><li key={row.key}>
              <span className={styles.typeLabel}>{t(row.kind+'Label')}</span>
              <span>{row.title}</span>
            </li>)}
          </ul>:<p className={styles.noItems}>{t('noTime')}</p>}
          {detail.related_time?.anniversarySuggestions?.length
            ?<p className={styles.contextNote}>{t('anniversaryHint')} · {detail.related_time.anniversarySuggestions.length}</p>
            :null}
        </section>
        <section className={styles.sideSection}>
          <h3>{t('spaceLucus')}</h3>
          {spaceRows.length?<ul className={styles.sideList}>
            {spaceRows.map(row=><li key={row.key}>
              <span className={styles.typeLabel}>{t(row.kind+'Label')}</span>
              <span>{row.title}</span>
            </li>)}
          </ul>:detail.location?<p className={styles.noItems}>{detail.location}</p>
            :<p className={styles.noItems}>{t('noSpace')}</p>}
        </section>
        <section className={styles.sideSection}>
          <h3>{t('keywordLucus')}</h3>
          {detail.keyword===false?<p className={styles.noItems}>{t('keywordDisabled')}</p>
            :keywordHits?.length?<ul className={styles.keywordList}>
              {keywordHits.slice(0,16).map(([word,count])=><li key={word}>
                <span>{word}</span><strong>{count}</strong>
              </li>)}
            </ul>:<p className={styles.noItems}>{keywordHits===null?t('keywordUnavailable'):t('noKeywords')}</p>}
        </section>
        <section className={styles.sideSection}>
          <h3>{t('sourceLucus')}</h3>
          {sourceLabel?<p className={styles.contextDate}>{t('siteLabel')} · {sourceLabel}</p>
            :<p className={styles.noItems}>{t('noSource')}</p>}
          {sourceLabel?<GalaxyLucusInterNet family="source"
            scopeId={detail.scope_id} row={detail}/>:null}
        </section>
      </div>:null}
    </aside>

    <section className={styles.centerPanel} aria-label={t('centerTitle')}>
      <header className={styles.centerHeader}>
        <p className={styles.eyebrow}>LOC · KNOWLEDGE GLOBE</p>
        <h1>{t('centerTitle')}</h1>
        <p>{t('centerHint')}</p>
      </header>

      <div className={styles.clusterStage} aria-live="polite">
        {searching?<p className={styles.emptyState}>{t('searching')}</p>:null}
        {!searching&&!results.length
          ?<p className={styles.emptyState}>{status||t('empty')}</p>
          :null}
        {!searching&&results.length
          ?<div className={styles.nodeGrid} role="list" aria-label={t('resultList')}>
            {results.map((item,index)=><article className={styles.articleNode}
              key={item.key} role="listitem">
              <button type="button" className={selected?.key===item.key?styles.selectedArticle:''}
                aria-pressed={selected?.key===item.key}
                onClick={()=>void selectArticle(item)}
                style={{animationDelay:Math.min(index*12,240)+'ms'}}>
                <span className={styles.nodePoint} aria-hidden="true"/>
                <span className={styles.nodeCopy}>
                  <strong>{item.title}</strong>
                  <small>{item.source}</small>
                  {item.date?<time dateTime={item.date}>{item.date}</time>:null}
                </span>
              </button>
            </article>)}
          </div>
          :null}
        {submittedQuery&&!searching
          ?<p className={styles.resultQuery}>{t('queryPrefix')}「{submittedQuery}」</p>
          :null}
        {detailStatus==='loading'?<p className={styles.detailStatus} role="status">{t('detailLoading')}</p>:null}
        {detailStatus==='error'?<p className={styles.error} role="alert">{detailError}</p>:null}
        {detail&&groups.length
          ?<GraphView graph={graph} groups={groups} mode={viewMode}
            onModeChange={setViewMode} onNodeAction={runGraphAction}
            t={t} rotation={rotation} setRotation={setRotation}/>
          :detail&&!groups.length?<p className={styles.noGraph}>{t('noRelations')}</p>:null}
        {error?<p className={styles.error} role="alert">{error}</p>:null}
      </div>

      <form className={styles.searchDock} onSubmit={runSearch}>
        <label className={styles.searchField}>
          <span>{t('searchLabel')}</span>
          <input type="search" value={query} onChange={event=>setQuery(event.target.value)}
            placeholder={t('searchPlaceholder')} autoComplete="off"
            aria-label={t('searchLabel')}/>
        </label>
        <button type="submit" disabled={searching||!query.trim()}>
          {searching?t('searchingButton'):t('searchButton')}
        </button>
      </form>
    </section>

    <aside className={styles.sidePanel} aria-label={t('rightTitle')}>
      <h2 className={styles.panelTitle}>{t('rightTitle')}</h2>
      {noArticleContext?<p className={styles.sideEmpty}>{t('rightEmpty')}</p>:null}
      {detailStatus==='loading'?<p className={styles.sideEmpty} role="status">{t('detailLoading')}</p>:null}
      {detailStatus==='error'?<p className={styles.sideEmpty} role="alert">{detailError}</p>:null}
      {detail?<div className={styles.sideSections}>
        <section className={styles.sideSection}>
          <h3>{t('relationTitle')}</h3>
          {relationRows.length?<ul className={styles.relationList}>
            {relationRows.map(row=><li key={row.key}>
              <span className={styles.typeLabel}>{row.label}</span>
              <button type="button" onClick={()=>void selectArticle({
                uid:row.uid,scopeId:detail.scope_id,title:row.title,
                source:detail.site||detail.scope_id
              })}>{row.title}</button>
            </li>)}
          </ul>:<p className={styles.noItems}>{t('noArticleRelations')}</p>}
        </section>
        <section className={styles.sideSection}>
          <h3>{t('sourceLinksTitle')}</h3>
          {externalRows.length?<ul className={styles.linkList}>
            {externalRows.map(row=><li key={row.key}>
              <span className={styles.typeLabel}>{row.label}</span>
              <a href={row.href} target="_blank" rel="noopener noreferrer">
                {row.href}
              </a>
            </li>)}
          </ul>:<p className={styles.noItems}>{t('noLinks')}</p>}
          {sourceEdges.some(edge=>edge.field==='site')&&sourceLabel
            ?<p className={styles.contextDate}>{t('siteLabel')} · {sourceLabel}</p>:null}
        </section>
      </div>:null}
    </aside>
  </section>;
}
