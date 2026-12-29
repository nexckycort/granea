import type {CameraId} from './analog-camera';

export const allDecades='Todas las décadas';
export const decades=['Años 60','Años 70','Años 80','Años 90','Años 2000'] as const;

/** The decade each fictional camera takes its look from. */
export const decadeOf:Record<CameraId,typeof decades[number]>={
 portrait:'Años 70',landscape:'Años 80',night:'Años 90',street:'Años 60',
 square:'Años 60',silver:'Años 60',slide:'Años 60',
 field:'Años 70',instant:'Años 70',archive:'Años 70',burn:'Años 70',
 wide:'Años 80',toy:'Años 80',
 disposable:'Años 90',tape:'Años 90',dawn:'Años 90',
 'tr-brisa':'Años 90','tr-palma':'Años 90','tr-muelle':'Años 90','tr-sol':'Años 90',
 'via-panela':'Años 90','via-bahia':'Años 60','via-cordillera':'Años 80','via-recreo':'Años 2000','via-salitre':'Años 2000',
 C8:'Años 2000',G8:'Años 2000',C7:'Años 2000',G4:'Años 2000',G6:'Años 2000',L9:'Años 2000',ccd:'Años 2000',coast:'Años 2000',
};
