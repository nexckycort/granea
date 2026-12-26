import {lazy, Suspense} from 'react';

const Screen = lazy(async () => ({default: (await import('../collage/workspace')).LayoutScreen}));

export default function LayoutScreenRoute() {
  return <Suspense fallback={null}><Screen /></Suspense>;
}
