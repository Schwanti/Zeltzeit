import { RouterProvider, createHashRouter } from 'react-router';
import { routes } from './app/routes.tsx';

const router = createHashRouter(routes);

export function App() {
  return <RouterProvider router={router} />;
}
