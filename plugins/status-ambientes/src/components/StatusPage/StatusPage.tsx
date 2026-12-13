import { InfoCard } from '@backstage/core-components';

type Ambiente = {
  nome: string;
  status: 'ok' | 'degradado' | 'fora';
  versao: string;
};

const ambientes: Ambiente[] = [
  { nome: 'Produção', status: 'ok', versao: 'v2.4.1' },
  { nome: 'Staging', status: 'degradado', versao: 'v2.5.0-rc1' },
  { nome: 'Dev', status: 'ok', versao: 'v2.5.0-dev' },
];

const corStatus = (status: Ambiente['status']): string => {
  if (status === 'ok') return 'green';
  if (status === 'degradado') return 'orange';
  return 'red';
};

export const StatusPage = () => (
  <div style={{ padding: 24, display: 'grid', gap: 16 }}>
    {ambientes.map(amb => (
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
