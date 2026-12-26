import {lazy, Suspense} from 'react';

const Screen = lazy(async () => ({default: (await import('../camera/camera-link')).CameraLink}));

export default function CameraLinkRoute() {
  return <Suspense fallback={null}><Screen /></Suspense>;
}
