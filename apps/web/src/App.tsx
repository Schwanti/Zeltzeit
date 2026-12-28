import { RouterProvider, createHashRouter } from 'react-router';
import { withPageTransitions } from './app/pageTransition.ts';
import { routes } from './app/routes.tsx';

const router = withPageTransitions(createHashRouter(routes));

export function App() {
  return <RouterProvider router={router} />;
}
