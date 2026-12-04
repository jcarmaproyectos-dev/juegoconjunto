import {getHexCorners,getHexEdges} from './hex.js';

const edgeKeys=new Set(['palisade','wall','gate']);
export const isFortPiece=key=>key==='tower'||edgeKeys.has(key);

// Whole millimetres give shared vertices the same key despite trig rounding.
const vertexKey=p=>Math.round(p.x*1000)+':'+Math.round(p.y*1000);
export function distanceToSegment(p,a,b){
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));
  return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
}

export function fortPlacement(index,key,point,size=40){
  if(!isFortPiece(key)||!Number.isInteger(index)||index<0||index>=size*size||
    !Number.isFinite(point?.x)||!Number.isFinite(point?.y))return null;
  const q=index%size,r=Math.floor(index/size);
  if(key==='tower'){
    const corners=getHexCorners(q,r);
    const v=corners.reduce((a,b)=>Math.hypot(b.x-point.x,b.y-point.y)<Math.hypot(a.x-point.x,a.y-point.y)?b:a);
    return {...v,vertexId:vertexKey(v),rotation:0};
  }
  const [a,b]=getHexEdges(q,r).reduce((a,b)=>distanceToSegment(point,...b)<distanceToSegment(point,...a)?b:a);
  const angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,segment:{a,b},
    edgeId:[vertexKey(a),vertexKey(b)].sort().join('/'),rotation:Math.round((angle+360)%180)};
}

export function siteDistance(site,x,y){
  if(site.segment)return distanceToSegment({x,y},site.segment.a,site.segment.b);
  return Math.hypot(site.x-x,site.y-y);
}

// New walls join at their ends and can meet a vertex tower. A building from an
// old save has no anchor and retains its original rectangular footprint.
export function conflictsWithSite(existing,proposed,key){
  if(existing.edgeId&&proposed.edgeId){
    if(existing.edgeId!==proposed.edgeId)return false;
    return !(key==='gate'&&(existing.key==='wall'||existing.key==='palisade'));
  }
  if(existing.vertexId&&proposed.vertexId)return existing.vertexId===proposed.vertexId;
  if((existing.segment&&proposed.vertexId)||(proposed.segment&&existing.vertexId))return false;
  if(existing.segment)return siteDistance(existing,proposed.x,proposed.y)<24;
  if(proposed.segment)return siteDistance(proposed,existing.x,existing.y)<24;
  return Math.abs(existing.x-proposed.x)<34&&Math.abs(existing.y-proposed.y)<26;
}
