'use client';

import {useState} from 'react';

export function filterLucusOptions(items,search,selected=''){
  const needle=String(search||'').normalize('NFKC').toLocaleLowerCase('zh-Hant').trim();
  if(!needle)return items;
  const filtered=items.filter(item=>String(item.searchText||item.label||'')
    .normalize('NFKC').toLocaleLowerCase('zh-Hant').includes(needle));
  if(selected&&!filtered.some(item=>item.id===selected)){
    const current=items.find(item=>item.id===selected);
    if(current)filtered.unshift(current);
  }
  return filtered;
}

// Presentation only. The Time and Space adapters own their branch semantics,
// selection actions and original record identities.
export default function LucusHierarchyPicker({
  className='',label,searchLabel,placeholder,levels,disabled=false,children=null
}){
  const [search,setSearch]=useState('');
  return <section className={['loc-lucus-select-workspace',className].filter(Boolean).join(' ')}
    aria-label={label}>
    <label className="loc-lucus-select-workspace__search">
      <span>{searchLabel}</span>
      <input type="search" className="scope-search-input" value={search}
        onChange={event=>setSearch(event.target.value)} placeholder={placeholder}/>
    </label>
    <div className="loc-lucus-select-workspace__levels">
      {levels.map(level=><section key={level.key} className="loc-lucus-select-workspace__field">
        <header><h3>{level.title}</h3><span>{level.count??level.items.length}</span></header>
        <label><span>{level.label}</span>
          <select className="scope-select" value={level.value||'__none__'}
            disabled={disabled||level.disabled}
            onChange={event=>{
              if(event.target.value!=='__none__')level.onSelect?.(event.target.value);
            }}>
            <option value="__none__">{level.placeholder||level.label}</option>
            {filterLucusOptions(level.items,search,level.value).map(item=>
              <option key={item.id} value={item.id}>
                {level.format?level.format(item):[item.label,item.meta].filter(Boolean).join(' · ')}
              </option>)}
          </select>
        </label>
        <button type="button" className="loc-button" disabled={disabled}
          onClick={level.onCreate}>＋ {level.createLabel}</button>
      </section>)}
    </div>
    {children?<div className="loc-lucus-select-workspace__detail">{children}</div>:null}
  </section>;
}
