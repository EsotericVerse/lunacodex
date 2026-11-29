'use client';
import {useState} from 'react';
import {motion,useReducedMotion} from 'motion/react';
import UiText from '../../../i18n/UiText';
import {useUiSection} from '../../../i18n/ui-locale';

export default function StatisticsDetails({children,summary=null,className='scope-stat-details',onOpen=null}){
  useUiSection('uiExtra.statisticsView');
  const [open,setOpen]=useState(false);
  const reduceMotion=useReducedMotion();
  return <details className={className} onToggle={event=>{const next=event.currentTarget.open;setOpen(next);if(next)onOpen?.();}}>
    <summary>{summary??<UiText id="uiExtra.statisticsView.viewDetails"/>}</summary>
    {open?<motion.div className="scope-stat-details__content"
      initial={reduceMotion?false:{opacity:0,y:8,height:0}}
      animate={{opacity:1,y:0,height:'auto'}}
      transition={{duration:reduceMotion?0:.24,ease:'easeOut'}}
      style={{overflow:'hidden'}}>
      {typeof children==='function'?children():children}
    </motion.div>:null}
  </details>;
}
