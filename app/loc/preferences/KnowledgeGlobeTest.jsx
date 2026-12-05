'use client';

import {useEffect,useRef,useState} from 'react';
import {useUiText} from '../../i18n/UiText';
import {useUiSection} from '../../i18n/ui-locale';
import {searchGalaxyRows} from '../galaxy/galaxy-query';
import {selectLocSearchScopes} from '../scope/scope-data';
import styles from './KnowledgeGlobeTest.module.css';

const RESULT_LIMIT=48;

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

export default function KnowledgeGlobeTest(){
  useUiSection('uiExtra.knowledgeGlobe');
  const t=useUiText();
  const [query,setQuery]=useState('');
  const [results,setResults]=useState([]);
  const [submittedQuery,setSubmittedQuery]=useState('');
  const [status,setStatus]=useState('');
  const [error,setError]=useState('');
  const [searching,setSearching]=useState(false);
  const scopesPromiseRef=useRef(null);
  const requestRef=useRef(null);
  const requestIdRef=useRef(0);

  useEffect(()=>()=>{ 
    requestIdRef.current++;
    requestRef.current?.abort();
  },[]);

  async function runSearch(event){
    event.preventDefault();
    const term=String(query||'').trim();
    requestRef.current?.abort();
    const requestId=++requestIdRef.current;

    if(!term){
      setResults([]);
      setSubmittedQuery('');
      setStatus(t('empty'));
      setError('');
      setSearching(false);
      requestRef.current=null;
      return;
    }

    const controller=new AbortController();
    requestRef.current=controller;
    const timeout=AbortSignal.timeout(60000);
    const signal=AbortSignal.any([controller.signal,timeout]);
    setSubmittedQuery(term);
    setResults([]);
    setStatus(t('searching'));
    setError('');
    setSearching(true);

    try{
      if(!scopesPromiseRef.current)
        scopesPromiseRef.current=selectLocSearchScopes();
      let scopes;
      try{
        scopes=await scopesPromiseRef.current;
      }catch(scopeError){
        scopesPromiseRef.current=null;
        throw scopeError;
      }
      if(requestId!==requestIdRef.current||signal.aborted)return;
      if(!Array.isArray(scopes)||!scopes.length){
        setStatus(t('noScopes'));
        return;
      }

      const response=await searchGalaxyRows(scopes,term,{
        limit:RESULT_LIMIT,
        sortDirection:'desc',
        signal
      });
      if(requestId!==requestIdRef.current||signal.aborted)return;

      const seen=new Set();
      const items=[];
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
      if(requestId!==requestIdRef.current||controller.signal.aborted)return;
      setStatus('');
      setError(signal.aborted?t('timeout'):String(searchError?.message||searchError||t('searchFailed')));
    }finally{
      if(requestId===requestIdRef.current){
        setSearching(false);
        if(requestRef.current===controller)requestRef.current=null;
      }
    }
  }

  return <section className={styles.layout} aria-label={t('title')}>
    <aside className={styles.sidePanel} aria-label={t('leftTitle')}>
      <h2 className={styles.panelTitle}>{t('leftTitle')}</h2>
      <p className={styles.sideEmpty}>{t('leftEmpty')}</p>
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
              key={item.key} role="listitem" style={{animationDelay:Math.min(index*12,240)+'ms'}}>
              <span className={styles.nodePoint} aria-hidden="true"/>
              <div className={styles.nodeCopy}>
                <h3>{item.title}</h3>
                <p>{item.source}</p>
                {item.date?<time dateTime={item.date}>{item.date}</time>:null}
              </div>
            </article>)}
          </div>
          :null}
        {submittedQuery&&!searching
          ?<p className={styles.resultQuery}>{t('queryPrefix')}「{submittedQuery}」</p>
          :null}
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
      <p className={styles.sideEmpty}>{t('rightEmpty')}</p>
    </aside>
  </section>;
}
