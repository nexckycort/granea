import {C} from '../theme/theme';
import type {CameraId} from './analog-camera';

type Guide='range'|'square'|'horizon'|'cross'|'circle'|'brackets';
function finder(code:string,accent:string,guide:Guide,radius:number){
 return {code,accent,guide,radius};
}

export const finders={
 'tr-brisa':finder('BRISA','#8BCAC9','horizon',30),
 'tr-palma':finder('PALMA','#B8CB81','range',30),
 'tr-muelle':finder('MUELLE','#75CADD','brackets',30),
 'tr-sol':finder('SOL 35','#FFBC70','circle',30),
 field:finder('F–35',C.amber,'range',30),
 square:finder('P–120',C.sand,'square',14),
 wide:finder('V–120','#A0D8CF','horizon',30),
 disposable:finder('N–27','#F4D74F','cross',18),
 instant:finder('POST','#FF9982','square',8),
 slide:finder('D–50','#FFB070','brackets',12),
 toy:finder('BOX','#EEA7DE','circle',18),
 ccd:finder('CCD','#A2E689','brackets',8),
 coast:finder('AZ–01','#78D8FF','horizon',12),
 silver:finder('AG–400',C.paper,'range',30),
 burn:finder('SOL','#FF8F55','circle',30),
 tape:finder('VHS 94','#8CF3C9','cross',6),
 archive:finder('NEG 72','#E7C487','brackets',30),
 dawn:finder('ALBA','#FFC1CB','circle',14),
} satisfies Record<CameraId,ReturnType<typeof finder>>;
