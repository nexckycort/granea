import {expect,test} from 'bun:test';
import {pinchedZoom} from '../src/camera/pinch-zoom';

test('two fingers zoom from where the camera was and stop at its limits',()=>{
 const range={min:1,max:5};
 expect(pinchedZoom(2,1.5,range)).toBe(3);
 expect(pinchedZoom(2,1.01,range)).toBe(2);
 expect(pinchedZoom(2,9,range)).toBe(5);
 expect(pinchedZoom(2,.1,range)).toBe(1);
});
