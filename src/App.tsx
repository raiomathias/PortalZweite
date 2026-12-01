import { HashRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProveedorSesion } from '@/auth/sesion';
import { ProveedorAvisos } from '@/components/ui';
import { ErrorApi } from '@/api/client';
import { Rutas } from './router';

const qc = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: (n, e) => n < 2 && e instanceof ErrorApi && e.code === 'RED' },
    mutations: { retry: false },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <ProveedorAvisos>
        <HashRouter>
          <ProveedorSesion>
            <Rutas />
          </ProveedorSesion>
        </HashRouter>
      </ProveedorAvisos>
    </QueryClientProvider>
  );
}
