import {
  InfoCard,
  Progress,
  ResponseErrorPanel,
} from '@backstage/core-components';
import { fetchApiRef, useApi } from '@backstage/frontend-plugin-api';
import useAsync from 'react-use/esm/useAsync';

type Ambiente = {
  nome: string;
  status: 'ok' | 'degradado' | 'fora';
  versao: string;
};

const corStatus = (status: Ambiente['status']): string => {
  if (status === 'ok') return 'green';
  if (status === 'degradado') return 'orange';
  return 'red';
};

export const StatusPage = () => {
  const { fetch } = useApi(fetchApiRef);

  const { value, loading, error } = useAsync(async (): Promise<Ambiente[]> => {
    const resp = await fetch('plugin://status-ambientes/status');
    if (!resp.ok) {
      throw new Error(`Falha ao consultar o backend: ${resp.status}`);
    }
    const data = await resp.json();
    return data.items;
  }, [fetch]);

  if (loading) {
    return <Progress />;
  }
  if (error) {
    return <ResponseErrorPanel error={error} />;
  }

  return (
    <div style={{ padding: 24, display: 'grid', gap: 16 }}>
      {(value ?? []).map(amb => (
        <InfoCard key={amb.nome} title={amb.nome}>
          <p>
            Status:{' '}
            <span style={{ color: corStatus(amb.status), fontWeight: 'bold' }}>
              {amb.status.toUpperCase()}
            </span>
          </p>
          <p>Versão: {amb.versao}</p>
        </InfoCard>
      ))}
    </div>
  );
};
