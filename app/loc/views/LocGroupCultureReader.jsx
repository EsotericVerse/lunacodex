'use client';

import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import dynamic from 'next/dynamic';
import {FeaturePage,WorkFullText} from '../../modular/ui';
import {featureNavigationHref,galaxyIdentityHref,galaxyRelationLinks}
  from '../../modular/routing/feature-navigation';
import {queryLocCultureArticleList,queryLocCultureTimeRiver,queryLocCultureDensity}
  from '../actions/culture/queries.mjs';
import {selectGalaxyIdentity} from '../galaxy/galaxy-query';
import {defaultScopeData} from '../scope/scope-data';
import {readPublicSourceTaxonomy} from '../source/catalog-public.mjs';
import {publicCultureSourceModel} from '../culture/public-source-river.mjs';
import {
  buildLocEraIndex,buildLocEraRiver,locEraWindows,mergeLocCultureDensityRows
} from '../culture/loc-group-river.mjs';
import {DEFAULT_YEAR_WINDOW} from '../preferences/default-year-window.mjs';
import {TERRITORY_STOPS,territoryLegendColor} from '../../modular/visual-palette.mjs';

const CultureTimeline=dynamic(()=>import('../../modular/modules/culture-timeline/CultureTimeline'),{
  loading:()=> <div className='scope-culture-density-loading' role='status' aria-busy='true'>
    <span className='scope-culture-density-loading__bar' aria-hidden='true'/>
    <span>正在準備時間長河…</span>
  </div>
});
const EMPTY=Object.freeze([]);
const NO_FOCUS=Object.freeze({});
const ARTICLE_PAGE_SIZE=20;
const Article=dynamic(()=>import('../../modular/Article'),{loading:()=>null});
const YEAR_WINDOWS=Object.freeze([Object.freeze({
  startDate:DEFAULT_YEAR_WINDOW.startDate,endDate:DEFAULT_YEAR_WINDOW.endDate
})]);
function rangeBounds(windows=[]){
  const starts=windows.map(row=>row.startDate).filter(Boolean).sort();
  const ends=windows.map(row=>row.endDate).filter(Boolean).sort();
  return {start:starts[0]||DEFAULT_YEAR_WINDOW.startDate,
    end:ends.at(-1)||DEFAULT_YEAR_WINDOW.endDate};
}
function mergeTimeRows(indexRows=[],rangeRows=[]){
  const rows=new Map();
  for(const row of [...indexRows,...rangeRows]){
    const key=String(row.scope_id||'')+':'+String(row.uid||'');
    if(key!==':')rows.set(key,row);
  }
  return [...rows.values()];
}

export default function LocGroupCultureReader(){
  const [indexRows,setIndexRows]=useState(EMPTY);
  const [rangeRows,setRangeRows]=useState(EMPTY);
  const [densityRows,setDensityRows]=useState(EMPTY);
  const [taxonomy,setTaxonomy]=useState(null);
  const [activeEraKey,setActiveEraKey]=useState('');
  const [rangeWindows,setRangeWindows]=useState(YEAR_WINDOWS);
  const [expandedSources,setExpandedSources]=useState(EMPTY);
  const [selectedSource,setSelectedSource]=useState(null);
  const [articleRows,setArticleRows]=useState(EMPTY);
  const [articleOffset,setArticleOffset]=useState(0);
  const [articleHasMore,setArticleHasMore]=useState(false);
  const [articlesPending,setArticlesPending]=useState(false);
  const [articleError,setArticleError]=useState('');
  const [fullArticleKey,setFullArticleKey]=useState('');
  const [fullDetail,setFullDetail]=useState(null);
  const [fullPending,setFullPending]=useState(false);
  const [fullError,setFullError]=useState('');
  const articleSequence=useRef(0);
  const fullSequence=useRef(0);
  const [pending,setPending]=useState(true);
  const [error,setError]=useState('');
  const sequence=useRef(0);
  const mounted=useRef(true);

  useEffect(()=>{
    mounted.current=true;
    return()=>{
      mounted.current=false;sequence.current++;
      articleSequence.current++;fullSequence.current++;
    };
  },[]);

  const eras=useMemo(()=>buildLocEraIndex(indexRows),[indexRows]);
  const activeEra=activeEraKey?eras.find(row=>row.key===activeEraKey)||null:null;
  const activeEraIndex=activeEra?eras.findIndex(row=>row.key===activeEra.key):-1;
  const bounds=useMemo(()=>rangeBounds(rangeWindows),[rangeWindows]);
  const timeRiver=useMemo(()=>buildLocEraRiver(
    mergeTimeRows(indexRows,rangeRows),activeEra?.key||'',rangeWindows
  ),[indexRows,rangeRows,activeEra?.key,rangeWindows]);
  const daily=useMemo(()=>mergeLocCultureDensityRows(densityRows),[densityRows]);
  const sourceRiver=useMemo(()=>publicCultureSourceModel(
    daily,taxonomy,expandedSources,bounds.start,bounds.end
  ),[daily,taxonomy,expandedSources,bounds.start,bounds.end]);
  const sourceOrder=timeRiver.groups.length+2;
  const groups=useMemo(()=>[
    ...timeRiver.groups,
    ...sourceRiver.groups.map((group,index)=>({
      ...group,
      order:sourceOrder+(Number.isFinite(Number(group.order))?Number(group.order):index),
      className:[group.className,'scope-culture-source-layer'].filter(Boolean).join(' ')
    }))
  ],[timeRiver.groups,sourceRiver.groups,sourceOrder]);
  const items=useMemo(()=>[
    ...timeRiver.items,
    ...sourceRiver.items.map(item=>({...item,
      group_order:sourceOrder+(Number(item.group_order)||0)}))
  ],[timeRiver.items,sourceRiver.items,sourceOrder]);


  useEffect(()=>{
    let active=true;
    const request=++sequence.current;
    const load=async()=>{
      setPending(true);setError('');
      try{
        const [timeResult,densityResult,taxonomyResult]=await Promise.all([
          queryLocCultureTimeRiver({mode:'index',ranges:YEAR_WINDOWS}),
          queryLocCultureDensity({ranges:YEAR_WINDOWS}),
          readPublicSourceTaxonomy()
        ]);
        if(!active||request!==sequence.current)return;
        const rows=Array.isArray(timeResult?.data?.rows)?timeResult.data.rows:[];
        const choices=buildLocEraIndex(rows);
        const yearStart=DEFAULT_YEAR_WINDOW.startDate,yearEnd=DEFAULT_YEAR_WINDOW.endDate;
        const current=choices.find(era=>era.ranges.some(range=>
          String(range.end_date||range.start_date)>=yearStart&&
          String(range.start_date)<=yearEnd))||null;
        setIndexRows(rows);
        setTaxonomy(taxonomyResult||null);
        setActiveEraKey(current?.key||'');
        setRangeRows(EMPTY);
        setRangeWindows(YEAR_WINDOWS);
        setDensityRows(Array.isArray(densityResult?.data?.rows)?densityResult.data.rows:[]);
        setExpandedSources([]);
        setSelectedSource(null);
      }catch(reason){
        if(active&&request===sequence.current)setError(String(reason?.message||reason));
      }finally{
        if(active&&request===sequence.current)setPending(false);
      }
    };
    void load();
    return()=>{active=false;sequence.current++;};
  },[]);

  useEffect(()=>{
    if(!selectedSource)return undefined;
    let active=true;
    const request=++articleSequence.current;
    fullSequence.current++;
    setArticleRows(EMPTY);setArticleOffset(0);setArticleHasMore(false);
    setArticleError('');setArticlesPending(true);
    setFullArticleKey('');setFullDetail(null);setFullPending(false);setFullError('');
    void queryLocCultureArticleList({
      ranges:rangeWindows,sites:selectedSource.sites||[],offset:0,limit:ARTICLE_PAGE_SIZE
    }).then(result=>{
      if(!active||request!==articleSequence.current)return;
      const page=result?.data||{};
      setArticleRows(Array.isArray(page.rows)?page.rows:[]);
      setArticleOffset(Number(page.nextOffset)||0);
      setArticleHasMore(Boolean(page.hasMore));
    }).catch(reason=>{
      if(active&&request===articleSequence.current)
        setArticleError(String(reason?.message||reason));
    }).finally(()=>{
      if(active&&request===articleSequence.current)setArticlesPending(false);
    });
    return()=>{
      active=false;
      if(articleSequence.current===request)articleSequence.current++;
      fullSequence.current++;
    };
  },[selectedSource,rangeWindows]);

  const loadMoreArticles=async()=>{
    if(!selectedSource||articlesPending||!articleHasMore)return;
    const request=++articleSequence.current;
    setArticlesPending(true);setArticleError('');
    try{
      const result=await queryLocCultureArticleList({
        ranges:rangeWindows,sites:selectedSource.sites||[],
        offset:articleOffset,limit:ARTICLE_PAGE_SIZE
      });
      if(request!==articleSequence.current)return;
      const page=result?.data||{},next=Array.isArray(page.rows)?page.rows:[];
      setArticleRows(current=>{
        const seen=new Set(current.map(row=>String(row.scope_id)+':'+String(row.uid)));
        return [...current,...next.filter(row=>!seen.has(String(row.scope_id)+':'+String(row.uid)))];
      });
      setArticleOffset(Number(page.nextOffset)||articleOffset);
      setArticleHasMore(Boolean(page.hasMore));
    }catch(reason){
      if(request===articleSequence.current)setArticleError(String(reason?.message||reason));
    }finally{
      if(request===articleSequence.current)setArticlesPending(false);
    }
  };

  const toggleFullArticle=async row=>{
    const key=String(row?.scope_id||'')+':'+String(row?.uid||'');
    if(!row?.uid||row.extract!==true)return;
    if(fullArticleKey===key){
      fullSequence.current++;
      setFullArticleKey('');setFullDetail(null);setFullPending(false);setFullError('');
      return;
    }
    const request=++fullSequence.current;
    setFullArticleKey(key);setFullDetail(null);setFullPending(true);setFullError('');
    try{
      const detail=await selectGalaxyIdentity(defaultScopeData(row.scope_id),row.uid);
      if(request!==fullSequence.current)return;
      if(!detail)throw new Error('本文目前無法閱讀，可能已隱藏或未開放全文。');
      setFullDetail(detail);
    }catch(reason){
      if(request===fullSequence.current)setFullError(String(reason?.message||reason));
    }finally{
      if(request===fullSequence.current)setFullPending(false);
    }
  };

  const closeSourceArticles=()=>{
    articleSequence.current++;fullSequence.current++;
    setSelectedSource(null);setArticleRows(EMPTY);setArticleOffset(0);
    setArticleHasMore(false);setArticlesPending(false);setArticleError('');
    setFullArticleKey('');setFullDetail(null);setFullPending(false);setFullError('');
  };

  const navigateEra=useCallback(async direction=>{
    if(pending||!eras.length)return;
    const current=activeEraIndex;
    const nextIndex=current<0
      ?(direction==='previous'?0:-1)
      :direction==='previous'?current+1:current-1;
    if(nextIndex<0||nextIndex>=eras.length)return;
    const next=eras[nextIndex],windows=locEraWindows(next);
    if(!windows.length){
      setError('這個時代沒有有效的時間區間，無法載入河道。');
      return;
    }
    const request=++sequence.current;
    setPending(true);setError('');
    // Keep the current vis-timeline mounted and visible until BOTH bounded
    // queries finish. The two datasets are committed atomically below.
    try{
      const [timeResult,densityResult]=await Promise.all([
        queryLocCultureTimeRiver({mode:'range',ranges:windows}),
        queryLocCultureDensity({ranges:windows})
      ]);
      if(!mounted.current||request!==sequence.current)return;
      setActiveEraKey(next.key);
      setRangeWindows(windows);
      setRangeRows(Array.isArray(timeResult?.data?.rows)?timeResult.data.rows:[]);
      setDensityRows(Array.isArray(densityResult?.data?.rows)?densityResult.data.rows:[]);
      setExpandedSources([]);
      setSelectedSource(null);
    }catch(reason){
      if(mounted.current&&request===sequence.current)
        setError(String(reason?.message||reason));
    }finally{
      if(mounted.current&&request===sequence.current)setPending(false);
    }
  },[pending,eras,activeEraIndex]);

  const toggleSource=group=>{
    const id=String(group||'');
    if(!id.startsWith('dual:source:'))return;
    const uid=id.slice('dual:source:'.length);
    setExpandedSources(current=>current.includes(uid)
      ?current.filter(value=>value!==uid):[...current,uid]);
  };
  const selectSource=group=>{
    const id=String(group||'');
    if(!id.startsWith('dual:source:'))return;
    const source=sourceRiver.sites.find(row=>row.key===id)||null;
    if(!source)return;
    setSelectedSource(source);
  };

  const canRender=Boolean(indexRows.length||items.length);
  return <FeaturePage featureId='culture'>
    <section className='loc-card scope-feature-card scope-feature-card-wide'>
      <div className='scope-culture-river-toolbar'>
        <div>
          <p className='loc-eyebrow'>LOCLucus · TLucus</p>
          <h3>文化時間長河</h3>
        </div>
        {activeEra?<div className='scope-culture-river-era-caption' aria-live='polite'>
          <strong>{activeEra.title}</strong>
          <span>{activeEra.scope_id} · {bounds.start} ～ {bounds.end}</span>
        </div>:<span className='scope-status'>{DEFAULT_YEAR_WINDOW.label}</span>}
      </div>
      {error?<p className='scope-status scope-error' role='alert'>{error}</p>:null}
      {pending&&!canRender?<div className='scope-culture-density-loading' role='status' aria-live='polite' aria-busy='true'>
        <span className='scope-culture-density-loading__bar' aria-hidden='true'/>
        <span>正在載入時間定錨與文章密度…</span>
      </div>:null}
      {pending&&canRender?<p className='scope-status' role='status' aria-live='polite'>
        正在切換時代；目前河道保持顯示。</p>:null}
      {!pending&&!error&&!activeEra?<p className='scope-status'>{eras.length
        ?'目前顯示近一年；可使用河道左側箭頭回溯較早時代。'
        :'目前尚未建立可顯示的時代定錨。'}</p>:null}
      {taxonomy&&canRender?<div className='scope-culture-layer-legend' role='group' aria-label='時間與文章密度圖例'>
        <div className='scope-culture-layer-legend__time'>
          <span><i className='is-era' aria-hidden='true'/>時代</span>
          <span><i className='is-period' aria-hidden='true'/>期間</span>
          <span><i className='is-lucus' aria-hidden='true'/>時間定錨</span>
        </div>
        <div className='scope-culture-layer-legend__density' aria-label='單日文章數密度'>
          {TERRITORY_STOPS.map(([minimum],index)=>{
            const maximum=TERRITORY_STOPS[index+1]?.[0];
            const label=minimum===0?'1–2':maximum?`${minimum}–${maximum-1}`:`${minimum}+`;
            return <span key={minimum}><i style={{background:territoryLegendColor(index)}} aria-hidden='true'/>{label} 篇</span>;
          })}
        </div>
      </div>:null}
      {canRender?<CultureTimeline
        items={items}
        eraRanges={timeRiver.items}
        extraGroups={groups}
        focus={NO_FOCUS}
        mode='source'
        heightVariant='double'
        naturalSourceHeight
        stackItems
        windowStart={bounds.start}
        windowEnd={bounds.end}
        onEraNavigate={eras.length?direction=>void navigateEra(direction):null}
        eraNavigationDisabled={{
          previous:pending||!eras.length||activeEraIndex>=eras.length-1,
          next:pending||activeEraIndex<=0
        }}
        onGroupToggle={toggleSource}
        onGroupSelect={selectSource}
      />:null}
      {selectedSource?<section className='scope-card scope-culture-source-detail'>
        <div className='scope-culture-source-detail-heading'>
          <h4>{selectedSource.label} · 文章列表（{Number(selectedSource.count||0).toLocaleString()} 篇）</h4>
          <button type='button' className='loc-button' onClick={closeSourceArticles}>收合列表</button>
        </div>
        {articleError?<p role='alert' className='scope-status scope-error'>{articleError}</p>:null}
        {articlesPending&&!articleRows.length?<p className='scope-status' role='status'>正在載入文章列表…</p>:null}
        <div className='loc-public-article-list scope-culture-source-work-scroll' aria-live='polite'>
          {articleRows.map((row,index)=>{
            const key=String(row.scope_id||'')+':'+String(row.uid||'');
            if(row.hidden)return <div className='scope-work-list-row scope-status' key={key||index}>本文已隱藏</div>;
            const detail=fullArticleKey===key&&String(fullDetail?.uid||'')===String(row.uid)?fullDetail:null;
            return <Article key={key||index}
              uid={row.uid} title={row.title||'未命名文章'}
              articleHref={galaxyIdentityHref(row.scope_id,row.uid)}
              scopeId={row.scope_id} date={row.date} source={detail?.site||row.site||''}
              detailReading={Boolean(detail)}
              relationLinks={detail?galaxyRelationLinks(row.scope_id,detail):[]}
              relatedMedia={detail?.related_media||[]}
              relatedTime={detail?.related_time||null}
              relatedSpace={detail?.related_space||null}
              relatedStatistics={detail?.related_statistics||null}
              articleScopeId={row.scope_id}
              articleDate={detail?.article_day||detail?.date||row.date||''}
              articleCreateTime={detail?.createtime||row.createtime||''}
              tracePlace={detail?.trace_place||null}
              traceHref={detail?.trace_place
                ?featureNavigationHref(row.scope_id,'trace',{place:detail.trace_place.uid}):''}
              locationName={detail?.location||''}
              links={detail?.links||[]}
              editOnCardClick={false}>
              {row.extract===true?<WorkFullText
                open={fullArticleKey===key}
                loading={fullPending&&fullArticleKey===key}
                error={fullArticleKey===key?fullError:''}
                content={detail?.content||''}
                onToggle={()=>void toggleFullArticle(row)}
              />:<span className='scope-status'>僅顯示列表，禁止閱讀全文</span>}
            </Article>;
          })}
        </div>
        {articlesPending&&articleRows.length?<p className='scope-status' role='status'>正在載入下一批文章…</p>:null}
        {!articlesPending&&!articleError&&!articleRows.length?<p className='scope-status'>此來源在目前時代沒有文章。</p>:null}
        {articleHasMore?<nav className='scope-article-page-nav' aria-label='文章列表分頁'>
          <span>已載入 {articleRows.length} 篇</span>
          <button type='button' className='loc-button' disabled={articlesPending}
            onClick={()=>void loadMoreArticles()}>載入更多</button>
        </nav>:null}
      </section>:null}
    </section>
  </FeaturePage>;
}
