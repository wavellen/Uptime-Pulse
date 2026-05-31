import { FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import * as checkService from '../services/check.service';
import { handleServiceError } from '../utils/error';

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  from: z.coerce.date()
    .optional()
    .refine(d => d === undefined || !isNaN(d.getTime()), { message: 'Invalid date' }),
  to: z.coerce.date()
    .optional()
    .refine(d => d === undefined || !isNaN(d.getTime()), { message: 'Invalid date' }),
}).refine(data => {
  if (data.from && data.to) return data.from <= data.to;
  return true;
}, { message: 'from must be before to', path: ['from'] });

export async function getChecksHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    const { monitorId } = request.params as { monitorId: string };
    const query = querySchema.parse(request.query);
    const result = await checkService.getChecks(monitorId, request.user.userId, query.page, query.limit, query.from, query.to);
    reply.send(result);
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      reply.status(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: error.errors[0].message,
      });
      return;
    }
    handleServiceError(reply, error);
  }
}

export async function getCheckHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    const { monitorId, checkId } = request.params as { monitorId: string; checkId: string };
    const check = await checkService.getCheckById(monitorId, checkId, request.user.userId);
    reply.send(check);
  } catch (error: unknown) {
    handleServiceError(reply, error);
  }
}
