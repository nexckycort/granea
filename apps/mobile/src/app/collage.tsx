import {lazy, Suspense} from 'react';

const Screen = lazy(async () => ({default: (await import('../collage/workspace')).Workspace}));

export default function FreeScreenRoute() {
  return <Suspense fallback={null}><Screen /></Suspense>;
}
