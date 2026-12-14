import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { ValidationError } from '../errors/AppError';

interface RequestSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

// Parsed values go to res.locals.validated because Express 5 makes req.query and
// req.params read-only; only req.body can be replaced with its parsed version.
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, res, next) => {
    const issues: { location: string; path: string; message: string }[] = [];
    const validated: Record<string, unknown> = {};

    for (const location of ['body', 'query', 'params'] as const) {
      const schema = schemas[location];
      if (!schema) continue;

      const result = schema.safeParse(req[location]);
      if (result.success) {
        validated[location] = result.data;
      } else {
        for (const issue of result.error.issues) {
          issues.push({ location, path: issue.path.join('.'), message: issue.message });
        }
      }
    }

    if (issues.length > 0) {
      next(new ValidationError(issues));
      return;
    }

    if (validated.body !== undefined) req.body = validated.body;
    res.locals.validated = validated;
    next();
  };
}
