import {expect,test} from 'bun:test';
import {grids,ratios,templateBoard,templates} from '../src/collage/composition';
import {gridBoard} from '../src/collage/designs';
import {routedBoard,templateParams} from '../src/collage/template-route';

test('Collages opens the displayed layout at the selected ratio',()=>{
 for(const ratio of ratios){
  const boards=[...templates.map((_,i)=>templateBoard(i,ratio)),...grids(4).map((_,i)=>gridBoard(4,ratio,i))];
  for(const board of boards)expect(routedBoard(templateParams(board))).toEqual(board);
 }
 expect(routedBoard({kind:'grid',design:'-1',ratio:'4:5'})).toBeUndefined();
 expect(routedBoard({kind:'template',design:'0',ratio:'bad'})).toBeUndefined();
});
