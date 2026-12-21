import assert from "node:assert/strict";
import test from "node:test";
import {projectedCropCenter} from "./tools/studio.js";
test("tilted and perspective crops follow the rendered bounds at their own height",()=>{
  const crop={x:0.1,y:0.1,width:0.8,height:0.2};
  for (const depth of [0,0.32]){
    const p=(u:number,v:number)=>({x:100+(600*u-140*v)/(1+depth*u),y:200+(50*u+1100*v)/(1+depth*u)});
    const center=projectedCropCenter(crop,[p(0,0),p(1,0),p(1,1),p(0,1)]);
    const points=[p(.1,.1),p(.9,.1),p(.9,.3),p(.1,.3)];
    for(const k of ["x","y"] as const){
      const values=points.map(pt=>pt[k]);
      assert.ok(Math.abs(center[k]-(Math.min(...values)+Math.max(...values))/2)<1e-6);
    }
  }
  const a={x:1,y:2};
  assert.throws(()=>projectedCropCenter(crop,[a,a,a,a]));
});
