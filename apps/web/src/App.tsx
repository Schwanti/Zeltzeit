import { RouterProvider, createHashRouter } from 'react-router';
import { withPageTransitions } from './app/pageTransition.ts';
import { routes } from './app/routes.tsx';
import { enableSwipeBack } from './app/swipeBack.ts';

const router = withPageTransitions(createHashRouter(routes));
enableSwipeBack(router);

export function App() {
  return <RouterProvider router={router} />;
}
