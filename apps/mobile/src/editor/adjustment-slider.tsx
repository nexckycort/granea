import {memo, useCallback} from 'react';
import {Control} from '../components/ui/ui';
import type {Edit} from './model';

export type NumKey = {[K in keyof Edit]-?: Edit[K] extends number ? K : never}[keyof Edit];

type Props = {
 field: NumKey;
 name: string;
 value: number;
 min: number;
 max: number;
 format?: (value: number) => string;
 change: (delta: Partial<Edit>) => void;
};

export const AdjustmentSlider = memo(function AdjustmentSlider({field,change,...props}: Props) {
 const onChange = useCallback((value: number) => change({[field]: value}), [change,field]);
 return <Control resetValue={0} {...props} onChange={onChange}/>;
});
