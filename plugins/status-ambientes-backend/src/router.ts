import { LoggerService } from '@backstage/backend-plugin-api';
import express from 'express';
import Router from 'express-promise-router';

export async function createRouter({
  logger,
}: {
  logger: LoggerService;
}): Promise<express.Router> {
  const router = Router();

  router.get('/status', async (_req, res) => {
    logger.info('Consultando status dos ambientes');

    // Aqui você buscaria dados reais de um sistema externo
    res.json({
      items: [
        { nome: 'Produção', status: 'degradado', versao: 'v2.4.1' },
        { nome: 'Staging', status: 'degradado', versao: 'v2.5.0-rc1' },
        { nome: 'Dev', status: 'ok', versao: 'v2.5.0-dev' },
      ],
    });
  });

  return router;
}
