const WIDTH=1100,HEIGHT=680,CENTER_X=WIDTH/2,CENTER_Y=HEIGHT/2;
const GOLDEN_ANGLE=Math.PI*(3-Math.sqrt(5));
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const normalize=v=>{
  const length=Math.hypot(v.x,v.y,v.z)||1;
  return {x:v.x/length,y:v.y/length,z:v.z/length};
};
const cross=(a,b)=>({
  x:a.y*b.z-a.z*b.y,
  y:a.z*b.x-a.x*b.z,
  z:a.x*b.y-a.y*b.x
});
function groupOf(node){
  const index=String(node?.id||'').indexOf(':');
  return index<0?'':String(node.id).slice(0,index);
}
function branchDirections(branches){
  const count=Math.max(1,branches.length);
  return new Map(branches.map((node,index)=>{
    const y=1-(2*(index+.5)/count);
    const radius=Math.sqrt(Math.max(0,1-y*y));
    const angle=GOLDEN_ANGLE*index;
    return [node.id,{x:Math.cos(angle)*radius,y,z:Math.sin(angle)*radius}];
  }));
}
function project3d(point,yaw,pitch){
  const cy=Math.cos(yaw),sy=Math.sin(yaw);
  const x=point.x*cy+point.z*sy;
  const z=-point.x*sy+point.z*cy;
  const cp=Math.cos(pitch),sp=Math.sin(pitch);
  const y=point.y*cp-z*sp;
  const depth=point.y*sp+z*cp;
  const normalizedDepth=clamp((depth+300)/600,0,1);
  const scale=.72+normalizedDepth*.46;
  return {
    x:CENTER_X+x*scale,
    y:CENTER_Y+y*scale,
    depth,
    scale,
    opacity:.34+normalizedDepth*.62
  };
}

/**
 * Pure React/SVG graph projection. No DOM renderer, graph package, canvas,
 * network instance or browser-global dependency is required.
 */
export function knowledgeGlobePositions(graph,{mode='2d',yaw=0,pitch=0}={}){
  const nodes=Array.isArray(graph?.nodes)?graph.nodes:[];
  const branches=nodes.filter(node=>node.kind==='branch');
  const leaves=nodes.filter(node=>node.kind==='leaf');
  const positions=new Map();
  const branchIndex=new Map(branches.map((node,index)=>[node.id,index]));

  if(mode!=='3d'){
    const radius=branches.length>1?188:0;
    const angles=new Map(branches.map((node,index)=>[
      node.id,-Math.PI/2+(Math.PI*2*index/Math.max(1,branches.length))
    ]));
    positions.set('root',{x:CENTER_X,y:CENTER_Y,depth:0,scale:1,opacity:1});
    for(const node of branches){
      const angle=angles.get(node.id);
      positions.set(node.id,{
        x:CENTER_X+Math.cos(angle)*radius,
        y:CENTER_Y+Math.sin(angle)*radius,
        depth:0,scale:1,opacity:1
      });
    }
    for(const node of leaves){
      const group=groupOf(node),branchId='branch:'+group;
      const siblings=leaves.filter(item=>groupOf(item)===group);
      const index=siblings.findIndex(item=>item.id===node.id);
      const angle=angles.get(branchId)??-Math.PI/2;
      const spread=Math.min(1.35,Math.max(.24,siblings.length*.095));
      const offset=siblings.length>1
        ?((index/(siblings.length-1))-.5)*spread:0;
      const theta=angle+offset;
      const branch=positions.get(branchId)||{x:CENTER_X,y:CENTER_Y};
      positions.set(node.id,{
        x:branch.x+Math.cos(theta)*124,
        y:branch.y+Math.sin(theta)*124,
        depth:0,scale:1,opacity:1
      });
    }
    return positions;
  }

  const directions=branchDirections(branches);
  const vectors=new Map([['root',{x:0,y:0,z:0}]]);
  for(const node of branches){
    const direction=directions.get(node.id)||{x:1,y:0,z:0};
    vectors.set(node.id,{
      x:direction.x*170,y:direction.y*170,z:direction.z*170
    });
  }
  for(const node of leaves){
    const group=groupOf(node),branchId='branch:'+group;
    const direction=directions.get(branchId)||{x:1,y:0,z:0};
    const siblings=leaves.filter(item=>groupOf(item)===group);
    const index=siblings.findIndex(item=>item.id===node.id);
    const angle=(Math.PI*2*index/Math.max(1,siblings.length))-.35;
    let tangent=normalize(cross(direction,{x:0,y:1,z:0}));
    if(Math.hypot(tangent.x,tangent.y,tangent.z)<.001)
      tangent=normalize(cross(direction,{x:1,y:0,z:0}));
    const bitangent=normalize(cross(direction,tangent));
    const spread=44;
    vectors.set(node.id,{
      x:direction.x*250+(tangent.x*Math.cos(angle)+bitangent.x*Math.sin(angle))*spread,
      y:direction.y*250+(tangent.y*Math.cos(angle)+bitangent.y*Math.sin(angle))*spread,
      z:direction.z*250+(tangent.z*Math.cos(angle)+bitangent.z*Math.sin(angle))*spread
    });
  }
  for(const node of nodes){
    const vector=vectors.get(node.id)||{x:0,y:0,z:0};
    positions.set(node.id,project3d(vector,yaw,pitch));
  }
  return positions;
}
