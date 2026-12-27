import assert from "node:assert/strict";
import test from "node:test";
import {linkedPlacement, projectedCropCenter} from "./tools/studio.js";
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

test("linked placement accounts for stitched offsets and preserves seam overflow", () => {
  const crop = { x: 0, y: 0, width: 1, height: 1 };
  const measurement = {
    panel: { x: 325, y: 10, width: 300, height: 650 },
    bounds: { x: 525, y: 110, width: 160, height: 60 },
    canvasWidth: 1290, canvasHeight: 2796,
  };
  const placement = linkedPlacement(crop, undefined, measurement);
  assert.equal(placement.position?.x, 1204);
  assert.equal(placement.position?.y, 559.2);
  assert.equal(placement.overflow, true);
  const corners = [{x:525,y:110},{x:685,y:110},{x:685,y:170},{x:525,y:170}] as const;
  assert.deepEqual(linkedPlacement(crop, [...corners]), {
    position: { x: 605, y: 140 }, overflow: true,
  });
  assert.throws(() => linkedPlacement(crop, [...corners], measurement));
  assert.deepEqual(linkedPlacement(crop), {});
});
