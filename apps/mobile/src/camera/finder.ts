import {C} from '../theme/theme';
import type {CameraId} from './analog-camera';

function finder(code:string,accent:string,radius:number){
 return {code,accent,radius};
}

export const finders={
 C8:finder('C8','#76AEB5',30),G8:finder('G8','#D7AB89',30),
 C7:finder('C7','#A6C5CF',30),
 G4:finder('G4','#B5DEFF',30),
 G6:finder('G6','#65CCCB',30),
 L9:finder('L9','#B6CDE7',30),
 'via-panela':finder('MIEL','#FFD078',30),
 'via-bahia':finder('BA–120','#94C8E1',30),
 'via-cordillera':finder('ANDES','#7AD4AB',30),
 'via-recreo':finder('R–00','#FFE3A6',30),
 'via-salitre':finder('SAL','#89C9CA',30),
 'tr-brisa':finder('BRISA','#8BCAC9',30),
 'tr-palma':finder('PALMA','#B8CB81',30),
 'tr-muelle':finder('MUELLE','#75CADD',30),
 'tr-sol':finder('SOL 35','#FFBC70',30),
 portrait:finder('RET',C.amber,30),
 landscape:finder('PAI','#A0D8CF',30),
 night:finder('NOC','#F4D74F',18),
 street:finder('CAL',C.paper,30),
 field:finder('F–35',C.amber,30),
 square:finder('P–120',C.sand,14),
 wide:finder('V–120','#A0D8CF',30),
 disposable:finder('N–27','#F4D74F',18),
 instant:finder('POST','#FF9982',8),
 slide:finder('D–50','#FFB070',12),
 toy:finder('BOX','#EEA7DE',18),
 ccd:finder('CCD','#A2E689',8),
 coast:finder('AZ–01','#78D8FF',12),
 silver:finder('AG–400',C.paper,30),
 burn:finder('SOL','#FF8F55',30),
 tape:finder('VHS 94','#8CF3C9',6),
 archive:finder('NEG 72','#E7C487',30),
 dawn:finder('ALBA','#FFC1CB',14),
} satisfies Record<CameraId,ReturnType<typeof finder>>;
